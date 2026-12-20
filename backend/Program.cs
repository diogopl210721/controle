using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using GestaoOrmelez;
using Microsoft.Extensions.Caching.Memory;

const string Admin = "ADMIN", Gestora = "GESTORA";

var builder = WebApplication.CreateBuilder(args);
string Obrigatoria(string nome) => builder.Configuration[nome] is { Length: > 0 } v ? v
    : throw new InvalidOperationException($"Variável de ambiente {nome} não configurada.");

var supabaseUrl = Obrigatoria("SUPABASE_URL").TrimEnd('/') + "/";
var chavePublica = Obrigatoria("SUPABASE_PUBLISHABLE_KEY");
var origens = Obrigatoria("CORS_ORIGINS").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

if (builder.Configuration["PORT"] is { Length: > 0 } porta) builder.WebHost.UseUrls($"http://0.0.0.0:{porta}");
builder.WebHost.ConfigureKestrel(k => { k.AddServerHeader = false; k.Limits.MaxRequestBodySize = 256 * 1024; });
builder.Services.AddHttpContextAccessor();
builder.Services.AddMemoryCache(o => o.SizeLimit = 1000);
builder.Services.AddHttpClient<Banco>(c =>
{
    c.BaseAddress = new Uri(supabaseUrl);
    c.DefaultRequestHeaders.Add("apikey", chavePublica);
    c.Timeout = TimeSpan.FromSeconds(20);
});
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(origens).WithMethods("GET", "POST", "PUT").WithHeaders("authorization", "content-type")
    .SetPreflightMaxAge(TimeSpan.FromHours(1))));
builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower;
    o.SerializerOptions.NumberHandling = JsonNumberHandling.AllowReadingFromString;
});
// Corpo malformado vira resposta clara em JSON (tratada no middleware abaixo).
builder.Services.Configure<RouteHandlerOptions>(o => o.ThrowOnBadRequest = true);
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(c => c.Request.Path == "/health"
        ? RateLimitPartition.GetNoLimiter("health")
        : RateLimitPartition.GetFixedWindowLimiter(Impressao(c.Request.Headers.Authorization.ToString()),
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 300, Window = TimeSpan.FromMinutes(1) }));
});

var app = builder.Build();
var json = app.Services.GetRequiredService<Microsoft.Extensions.Options.IOptions<Microsoft.AspNetCore.Http.Json.JsonOptions>>().Value.SerializerOptions;

app.UseCors();
app.Use(async (c, next) =>
{
    c.Response.Headers.CacheControl = "no-store";
    c.Response.Headers.XContentTypeOptions = "nosniff";
    try { await next(); }
    catch (ErroNegocio e) { await Falha(c, e.Status, e.Message); }
    catch (BadHttpRequestException e) { await Falha(c, e.StatusCode, "Dados inválidos. Confira os campos e tente novamente."); }
    catch (OperationCanceledException) when (c.RequestAborted.IsCancellationRequested) { }
    catch (Exception e)
    {
        app.Logger.LogError(e, "Erro não tratado em {Caminho}", c.Request.Path);
        await Falha(c, 500, "Erro inesperado. Tente novamente.");
    }
});
app.UseRateLimiter();

app.MapGet("/health", () => Results.Json(new { status = "ok", servico = "Gestão Ormelez API" }));
// Login por telefone: a API acha o e-mail da conta e autentica no Supabase Auth.
// Telefone desconhecido e senha errada dão a mesma resposta.
app.MapPost("/entrar", async (LoginTelefone corpo, Banco banco, IMemoryCache cache) =>
{
    var segredo = app.Configuration["LOGIN_TELEFONE_SEGREDO"];
    Regras.Exigir(!string.IsNullOrEmpty(segredo), "O acesso por telefone ainda não foi ativado. Entre com o e-mail.");
    var fone = new string((corpo.Telefone ?? "").Where(char.IsAsciiDigit).ToArray());
    if (fone.Length > 11 && fone.StartsWith("55")) fone = fone[2..];
    Regras.Exigir(fone.Length is 10 or 11, "Confira o telefone, com DDD.");
    Regras.Exigir(corpo.Senha is { Length: > 0 and <= 200 }, "Digite a senha.");

    var chave = "falhas:" + fone;
    var falhas = cache.Get<int>(chave);
    if (falhas >= 10) throw new ErroNegocio("Muitas tentativas. Aguarde 10 minutos e tente de novo.", 429);
    var sessao = await banco.EntrarPorTelefone(fone, corpo.Senha!, segredo!);
    if (sessao is null)
    {
        cache.Set(chave, falhas + 1, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(10) });
        throw new ErroNegocio("Telefone ou senha incorretos.", 401);
    }
    cache.Remove(chave);
    return Json(sessao);
});
app.MapGet("/", () => Results.Redirect("/health"));

// ---- Tudo em /api exige login E vínculo em ieq_usuarios -------------------------
var api = app.MapGroup("/api").AddEndpointFilter(async (ctx, next) =>
{
    var http = ctx.HttpContext;
    var cache = http.RequestServices.GetRequiredService<IMemoryCache>();
    var chave = "perfil:" + Impressao(http.Request.Headers.Authorization.ToString());
    if (!cache.TryGetValue(chave, out string? perfil) || perfil is null)
    {
        var eu = JsonNode.Parse(await http.RequestServices.GetRequiredService<Banco>().Chamar("ieq_eu"));
        perfil = eu?["perfil"]?.GetValue<string>() ?? throw new ErroNegocio("Sua conta não tem acesso ao Gestão Ormelez.", 403);
        if (http.Request.Path == "/api/eu") return await next(ctx);
        if (eu["trocar_senha"]?.GetValue<bool>() == true) throw new ErroNegocio("Crie a sua senha para continuar.", 403);
        cache.Set(chave, perfil, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(60) });
    }
    var exigido = http.GetEndpoint()?.Metadata.GetMetadata<ExigePerfil>()?.Perfil;
    if (exigido is not null && exigido != perfil)
        throw new ErroNegocio(exigido == Admin ? "Somente o Pr. José pode aprovar ou rejeitar projetos." : "Somente a Fran pode fazer lançamentos e alterações.", 403);
    return await next(ctx);
});

// ---- Consultas (os dois perfis) --------------------------------------------------
void Consulta(string rota, string funcao) => api.MapGet(rota, async (HttpRequest r, Banco b) => Json(await b.Chamar(funcao, Filtros(r))));
Consulta("/eu", "ieq_eu");
Consulta("/painel", "ieq_painel");
Consulta("/config", "ieq_config");
Consulta("/igreja/resumo", "ieq_igreja_resumo");
Consulta("/igreja/simulacao", "ieq_igreja_simular");
Consulta("/chacara/resumo", "ieq_chacara_resumo");
Consulta("/crl/resumo", "ieq_crl_resumo");
Consulta("/notificacoes", "ieq_notificacoes_listar");
api.MapGet("/agenda", async (DateOnly ini, DateOnly fim, Banco b) =>
{
    Regras.Exigir(fim >= ini && fim.DayNumber - ini.DayNumber <= 370, "Período inválido.");
    return Json(await b.Chamar("ieq_agenda_listar", new JsonObject { ["ini"] = ini.ToString("O"), ["fim"] = fim.ToString("O") }));
});

void Lista(string rota, string lista) => api.MapGet(rota, async (HttpRequest r, Banco b) =>
{
    var p = Filtros(r); p["lista"] = lista;
    return Json(await b.Chamar("ieq_listar", p));
});
Lista("/igreja/entradas", "igreja_entradas");
Lista("/igreja/despesas", "igreja_despesas");
Lista("/igreja/projetos", "projetos");
Lista("/chacara/eventos", "eventos");
Lista("/crl/alunos", "alunos");
Lista("/crl/mensalidades", "previsoes");
Lista("/crl/entradas", "crl_entradas");
Lista("/crl/despesas", "crl_despesas");

var tabelas = new Dictionary<string, string>
{
    ["igreja-entradas"] = "ieq_igreja_entradas", ["igreja-despesas"] = "ieq_igreja_despesas", ["projetos"] = "ieq_igreja_projetos",
    ["eventos"] = "ieq_chacara_eventos", ["alunos"] = "ieq_crl_alunos", ["crl-entradas"] = "ieq_crl_entradas", ["crl-despesas"] = "ieq_crl_despesas",
    ["agenda"] = "ieq_agenda"
};
api.MapGet("/historico/{tipo}/{id:guid}", async (string tipo, Guid id, Banco b) =>
    tabelas.TryGetValue(tipo, out var t) ? Json(await b.Chamar("ieq_historico_listar", new JsonObject { ["tabela"] = t, ["id"] = id.ToString() }))
        : throw new ErroNegocio("Tipo de registro inválido.", 404));

// ---- Gravações --------------------------------------------------------------------
// Comando = corpo tipado + validação + função do banco. "extra" acrescenta dados da rota.
void Gravar<T>(string metodo, string rota, string funcao, string? perfil, Action<JsonObject, RouteValueDictionary>? extra = null) where T : IComando
{
    var e = api.MapMethods(rota, [metodo], async (T corpo, HttpContext c, Banco b) =>
    {
        corpo.Validar();
        var p = JsonSerializer.SerializeToNode(corpo, json)!.AsObject();
        extra?.Invoke(p, c.Request.RouteValues);
        return Json(await b.Chamar(funcao, p));
    });
    if (perfil is not null) e.WithMetadata(new ExigePerfil(perfil));
}
void IdDaRota(JsonObject p, RouteValueDictionary r) => p["id"] = r["id"]!.ToString();
void Editar(JsonObject p, RouteValueDictionary r) { IdDaRota(p, r); p["editar"] = true; }

Gravar<SaldoInicial>("PUT", "/config/saldo-inicial", "ieq_config_salvar", Gestora);
Gravar<PadraoChacara>("PUT", "/config/chacara", "ieq_config_salvar", Gestora);
Gravar<Estorno>("POST", "/estornos", "ieq_estornar", Gestora);

Gravar<Entrada>("POST", "/igreja/entradas", "ieq_igreja_entrada_criar", Gestora);
Gravar<Despesa>("POST", "/igreja/despesas", "ieq_igreja_despesa_salvar", Gestora);
Gravar<Despesa>("PUT", "/igreja/despesas/{id:guid}", "ieq_igreja_despesa_salvar", Gestora, Editar);
Gravar<Pagar>("POST", "/igreja/despesas/{id:guid}/pagar", "ieq_despesa_pagar", Gestora, (p, r) => { IdDaRota(p, r); p["modulo"] = "IGREJA"; });

Gravar<Projeto>("POST", "/igreja/projetos", "ieq_projeto_salvar", Gestora);
Gravar<Projeto>("PUT", "/igreja/projetos/{id:guid}", "ieq_projeto_salvar", Gestora, Editar);
Gravar<MudarStatus>("POST", "/igreja/projetos/{id:guid}/status", "ieq_projeto_status", Gestora, IdDaRota);
Gravar<Decisao>("POST", "/igreja/projetos/{id:guid}/decisao", "ieq_projeto_decidir", Admin, IdDaRota);
Gravar<PagamentoProjeto>("POST", "/igreja/projetos/{projeto:guid}/pagamentos", "ieq_projeto_pagar", Gestora, (p, r) => p["projeto_id"] = r["projeto"]!.ToString());

Gravar<Evento>("POST", "/chacara/eventos", "ieq_evento_salvar", Gestora);
Gravar<Evento>("PUT", "/chacara/eventos/{id:guid}", "ieq_evento_salvar", Gestora, Editar);
Gravar<Participantes>("POST", "/chacara/eventos/{id:guid}/participantes", "ieq_evento_participantes", Gestora, IdDaRota);
Gravar<Motivo>("POST", "/chacara/eventos/{id:guid}/cancelar", "ieq_evento_cancelar", Gestora, IdDaRota);

Gravar<Aluno>("POST", "/crl/alunos", "ieq_aluno_salvar", Gestora);
Gravar<Aluno>("PUT", "/crl/alunos/{id:guid}", "ieq_aluno_salvar", Gestora, Editar);
Gravar<SituacaoAluno>("POST", "/crl/alunos/{id:guid}/situacao", "ieq_aluno_situacao", Gestora, IdDaRota);
Gravar<EntradaCrl>("POST", "/crl/entradas", "ieq_crl_entrada_criar", Gestora);
Gravar<DespesaCrl>("POST", "/crl/despesas", "ieq_crl_despesa_salvar", Gestora);
Gravar<DespesaCrl>("PUT", "/crl/despesas/{id:guid}", "ieq_crl_despesa_salvar", Gestora, Editar);
Gravar<Pagar>("POST", "/crl/despesas/{id:guid}/pagar", "ieq_despesa_pagar", Gestora, (p, r) => { IdDaRota(p, r); p["modulo"] = "CRL"; });

Gravar<Compromisso>("POST", "/agenda", "ieq_agenda_salvar", Gestora);
Gravar<Compromisso>("PUT", "/agenda/{id:guid}", "ieq_agenda_salvar", Gestora, IdDaRota);
api.MapPost("/agenda/{id:guid}/cancelar", async (Guid id, Banco b) => Json(await b.Chamar("ieq_agenda_cancelar", new JsonObject { ["id"] = id.ToString() })))
    .WithMetadata(new ExigePerfil(Gestora));
Gravar<Lidas>("POST", "/notificacoes/lidas", "ieq_notificacoes_ler", null);

app.Run();

static IResult Json(string conteudo) => Results.Text(conteudo, "application/json", Encoding.UTF8);
static string Impressao(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)));
static Task Falha(HttpContext c, int status, string mensagem)
{
    if (c.Response.HasStarted) return Task.CompletedTask;
    c.Response.StatusCode = status;
    return c.Response.WriteAsJsonAsync(new { erro = mensagem });
}
static JsonObject Filtros(HttpRequest r)
{
    var p = new JsonObject();
    foreach (var campo in new[] { "ini", "fim" })
        if (r.Query[campo].ToString() is { Length: > 0 } v)
            p[campo] = DateOnly.TryParseExact(v, "yyyy-MM-dd", out var d) ? d.ToString("O") : throw new ErroNegocio("Data inválida no filtro.");
    foreach (var campo in new[] { "pagina", "por_pagina", "ano" })
        if (r.Query[campo].ToString() is { Length: > 0 } v)
            p[campo] = int.TryParse(v, out var n) && n is > 0 and < 100000 ? n : throw new ErroNegocio("Filtro inválido.");
    foreach (var campo in new[] { "id", "aluno_id" })
        if (r.Query[campo].ToString() is { Length: > 0 } v)
            p[campo] = Guid.TryParse(v, out var g) ? g.ToString() : throw new ErroNegocio("Filtro inválido.");
    foreach (var campo in new[] { "status", "busca" })
        if (r.Query[campo].ToString().Trim() is { Length: > 0 and <= 200 } v) p[campo] = v;
    if (r.Query["valor"].ToString() is { Length: > 0 } valor)
    {
        var ok = decimal.TryParse(valor, System.Globalization.NumberStyles.AllowDecimalPoint, System.Globalization.CultureInfo.InvariantCulture, out var m);
        Regras.Dinheiro(ok ? m : null, "Valor"); p["valor"] = m;
    }
    return p;
}

record ExigePerfil(string Perfil);
record LoginTelefone(string? Telefone, string? Senha);

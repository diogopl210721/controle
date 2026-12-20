using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace GestaoOrmelez;

/// <summary>Erro que pode ser mostrado ao usuário.</summary>
public class ErroNegocio(string mensagem, int status = 422) : Exception(mensagem)
{
    public int Status { get; } = status;
}

/// <summary>
/// Chama as funções ieq_* do Supabase com o token de quem está logado. A API não tem
/// senha do banco nem service_role: o RLS e a checagem de perfil valem também no banco.
/// </summary>
public class Banco(HttpClient http, IHttpContextAccessor contexto, ILogger<Banco> log)
{
    public async Task<string> Chamar(string funcao, JsonObject? p = null)
    {
        var token = contexto.HttpContext?.Request.Headers.Authorization.ToString();
        if (string.IsNullOrEmpty(token) || !token.StartsWith("Bearer ", StringComparison.Ordinal))
            throw new ErroNegocio("Entre no sistema para continuar.", 401);

        using var req = new HttpRequestMessage(HttpMethod.Post, $"rest/v1/rpc/{funcao}");
        req.Headers.Authorization = AuthenticationHeaderValue.Parse(token);
        req.Content = new StringContent(new JsonObject { ["p"] = p ?? [] }.ToJsonString(), Encoding.UTF8, "application/json");

        HttpResponseMessage res;
        try { res = await http.SendAsync(req, contexto.HttpContext!.RequestAborted); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException && !contexto.HttpContext!.RequestAborted.IsCancellationRequested)
        {
            log.LogError(e, "Falha de comunicação com o banco em {Funcao}", funcao);
            throw new ErroNegocio("O banco de dados não respondeu. Tente novamente em instantes.", 503);
        }
        using (res)
        {
            var corpo = await res.Content.ReadAsStringAsync();
            if (res.IsSuccessStatusCode) return corpo;
            throw Traduzir(funcao, res.StatusCode, corpo);
        }
    }

    private ErroNegocio Traduzir(string funcao, HttpStatusCode status, string corpo)
    {
        string? codigo = null, mensagem = null;
        try
        {
            using var d = JsonDocument.Parse(corpo);
            if (d.RootElement.TryGetProperty("code", out var c)) codigo = c.ToString();
            if (d.RootElement.TryGetProperty("message", out var m)) mensagem = m.ToString();
        }
        catch (JsonException) { /* resposta que não é JSON */ }

        if (codigo == "P0001" && mensagem is not null) return new ErroNegocio(mensagem);
        if (codigo == "42501")
            return new ErroNegocio(mensagem is not null && !mensagem.StartsWith("permission denied") ? mensagem : "Você não tem permissão para esta ação.", 403);
        if (status == HttpStatusCode.Unauthorized) return new ErroNegocio("Sua sessão expirou. Entre novamente.", 401);
        log.LogError("Erro do banco em {Funcao}: {Status} {Codigo}", funcao, (int)status, codigo);
        if (codigo is not null && (codigo.StartsWith("22") || codigo.StartsWith("23")))
            return new ErroNegocio("Dados inválidos. Confira os campos e tente novamente.");
        return new ErroNegocio("Não foi possível concluir a operação. Tente novamente.", 502);
    }
}

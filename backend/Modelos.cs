namespace GestaoOrmelez;

// Dinheiro é sempre decimal (nunca double/float).
public interface IComando { void Validar(); }

public static class Regras
{
    public static void Exigir(bool ok, string mensagem) { if (!ok) throw new ErroNegocio(mensagem); }
    public static void Texto(string? v, string campo, int max = 200)
    {
        Exigir(!string.IsNullOrWhiteSpace(v), $"Preencha o campo: {campo}.");
        Limite(v, campo, max);
    }
    public static void Limite(string? v, string campo, int max = 2000) => Exigir((v?.Length ?? 0) <= max, $"O campo {campo} passou do tamanho permitido.");
    public static void Dinheiro(decimal? v, string campo, bool aceitaZero = false)
    {
        Exigir(v is not null, $"Preencha o campo: {campo}.");
        Exigir(aceitaZero ? v >= 0 : v > 0, $"{campo}: informe um valor {(aceitaZero ? "igual ou maior que" : "maior que")} zero.");
        Exigir(decimal.Round(v!.Value, 2) == v, $"{campo}: use no máximo duas casas decimais.");
    }
    public static void Id(Guid id) => Exigir(id != Guid.Empty, "Identificador do registro ausente.");
    public static void Um(string? v, string campo, params string[] opcoes) => Exigir(opcoes.Contains(v), $"{campo}: opção inválida.");
    public static void Distribuicao(decimal preco, decimal jose, decimal fran)
    {
        Dinheiro(preco, "Preço por participante", true); Dinheiro(jose, "Valor de José", true); Dinheiro(fran, "Valor de Fran", true);
        Exigir(jose + fran <= preco, "A soma dos valores de José e Fran não pode passar do preço por participante.");
    }
    public static void Despesa(string? status, DateOnly? pagamento)
    {
        Um(status, "Situação", "PREVISTA", "PAGA");
        Exigir(status != "PAGA" || pagamento is not null, "Informe a data do pagamento.");
    }
}

public record SaldoInicial(decimal? IgrejaSaldoInicial, DateOnly? IgrejaSaldoInicialData) : IComando
{
    public void Validar()
    {
        Regras.Exigir(IgrejaSaldoInicial is not null && decimal.Round(IgrejaSaldoInicial.Value, 2) == IgrejaSaldoInicial, "Informe o saldo inicial.");
        Regras.Exigir(IgrejaSaldoInicialData is not null, "Informe a data do saldo inicial.");
    }
}
public record PadraoChacara(decimal ChacaraPreco, decimal ChacaraValorJose, decimal ChacaraValorFran) : IComando
{
    public void Validar() => Regras.Distribuicao(ChacaraPreco, ChacaraValorJose, ChacaraValorFran);
}
public record Entrada(Guid Id, DateOnly? Data, decimal? Valor, string? Observacao) : IComando
{
    public void Validar() { Regras.Id(Id); Regras.Exigir(Data is not null, "Informe a data."); Regras.Dinheiro(Valor, "Valor"); Regras.Limite(Observacao, "Observação"); }
}
public record Despesa(Guid Id, string? Descricao, decimal? Valor, DateOnly? DataLancamento, DateOnly? Vencimento, string? Status, DateOnly? DataPagamento, string? Observacoes) : IComando
{
    public void Validar() { Regras.Id(Id); Regras.Texto(Descricao, "Descrição"); Regras.Dinheiro(Valor, "Valor"); Regras.Despesa(Status, DataPagamento); Regras.Limite(Observacoes, "Observações"); }
}
public record Pagar(DateOnly? DataPagamento) : IComando
{
    public void Validar() => Regras.Exigir(DataPagamento is not null, "Informe a data do pagamento.");
}
public record Estorno(string? Tipo, Guid Id, string? Motivo) : IComando
{
    public void Validar() { Regras.Id(Id); Regras.Um(Tipo, "Tipo", "IGREJA_ENTRADA", "IGREJA_DESPESA", "CRL_ENTRADA", "CRL_DESPESA"); Regras.Texto(Motivo, "Motivo", 500); }
}
public record Projeto(Guid Id, string? Nome, string? Descricao, string? Responsavel, decimal? ValorEstimado, DateOnly? DataCadastro, DateOnly? Prazo, string? Observacoes, bool Enviar) : IComando
{
    public void Validar() { Regras.Id(Id); Regras.Texto(Nome, "Nome do projeto"); Regras.Dinheiro(ValorEstimado, "Valor estimado"); Regras.Limite(Descricao, "Descrição"); Regras.Limite(Responsavel, "Responsável", 200); Regras.Limite(Observacoes, "Observações"); }
}
public record MudarStatus(string? Status) : IComando
{
    public void Validar() => Regras.Um(Status, "Situação", "EM_ELABORACAO", "AGUARDANDO_APROVACAO", "EM_EXECUCAO", "CONCLUIDO");
}
public record Decisao([property: System.Text.Json.Serialization.JsonPropertyName("decisao")] string? Resultado, decimal? Valor, string? Observacao) : IComando
{
    public void Validar() { Regras.Um(Resultado, "Decisão", "APROVADO", "REJEITADO"); Regras.Dinheiro(Valor, "Valor"); Regras.Limite(Observacao, "Observação"); }
}
public record PagamentoProjeto(Guid Id, DateOnly? Data, decimal? Valor, string? Observacao) : IComando
{
    public void Validar() { Regras.Id(Id); Regras.Exigir(Data is not null, "Informe a data."); Regras.Dinheiro(Valor, "Valor"); Regras.Limite(Observacao, "Observação"); }
}
public record Evento(Guid Id, string? Nome, string? Grupo, DateOnly? DataInicial, DateOnly? DataFinal, string? Responsavel, int Participantes, bool Alimentacao,
    decimal Preco, decimal ValorJose, decimal ValorFran, string? Observacoes) : IComando
{
    public void Validar()
    {
        Regras.Id(Id); Regras.Texto(Nome, "Nome do evento"); Regras.Exigir(DataInicial is not null, "Informe a data inicial.");
        Regras.Exigir(DataFinal is null || DataFinal >= DataInicial, "A data final não pode ser anterior à data inicial.");
        Regras.Exigir(Participantes is >= 0 and <= 100000, "Quantidade de participantes inválida.");
        Regras.Distribuicao(Preco, ValorJose, ValorFran);
        Regras.Limite(Grupo, "Grupo", 200); Regras.Limite(Responsavel, "Responsável", 200); Regras.Limite(Observacoes, "Observações");
    }
}
public record Participantes([property: System.Text.Json.Serialization.JsonPropertyName("participantes")] int Quantidade) : IComando
{
    public void Validar() => Regras.Exigir(Quantidade is >= 0 and <= 100000, "Quantidade de participantes inválida.");
}
public record Motivo([property: System.Text.Json.Serialization.JsonPropertyName("motivo")] string? Texto) : IComando
{
    public void Validar() => Regras.Texto(Texto, "Motivo", 500);
}
public record Aluno(Guid Id, string? Nome, DateOnly? DataEntrada, DateOnly? DataPrevistaSaida, string? Modalidade, decimal? ValorMensal, DateOnly? CobrarDesde, string? Observacoes) : IComando
{
    public void Validar()
    {
        Regras.Id(Id); Regras.Texto(Nome, "Nome"); Regras.Exigir(DataEntrada is not null, "Informe a data de entrada.");
        Regras.Um(Modalidade, "Modalidade", "PAGANTE", "G5");
        if (Modalidade == "PAGANTE") Regras.Dinheiro(ValorMensal, "Valor mensal");
        Regras.Limite(Observacoes, "Observações");
    }
}
public record SituacaoAluno(string? Acao, DateOnly? Data, int? Meses) : IComando
{
    public void Validar()
    {
        Regras.Um(Acao, "Ação", "CONCLUIDO", "DESLIGADO", "PRORROGAR");
        if (Acao == "PRORROGAR") Regras.Exigir(Meses is >= 1 and <= 24, "Informe de 1 a 24 meses.");
        else Regras.Exigir(Data is not null, "Informe a data de saída.");
    }
}
public record EntradaCrl(Guid Id, DateOnly? Data, decimal? Valor, Guid? PrevisaoId, Guid? AlunoId, string? Origem, string? Descricao, string? Observacao, bool DiretoJose) : IComando
{
    public void Validar()
    {
        Regras.Id(Id); Regras.Exigir(Data is not null, "Informe a data."); Regras.Dinheiro(Valor, "Valor");
        Regras.Exigir(PrevisaoId is not null || AlunoId is not null || !string.IsNullOrWhiteSpace(Origem), "Informe o aluno ou a origem do valor.");
        Regras.Limite(Origem, "Origem", 200); Regras.Limite(Descricao, "Descrição", 200); Regras.Limite(Observacao, "Observação");
    }
}
public record DespesaCrl(Guid Id, string? Categoria, string? Descricao, decimal? Valor, DateOnly? Data, DateOnly? Vencimento, string? Status, DateOnly? DataPagamento, string? Destinatario, string? Observacao) : IComando
{
    public void Validar()
    {
        Regras.Id(Id); Regras.Um(Categoria, "Categoria", "ENERGIA", "COMBUSTIVEL", "OPERACIONAL", "SALARIO", "OUTROS");
        Regras.Texto(Descricao, "Descrição"); Regras.Dinheiro(Valor, "Valor"); Regras.Despesa(Status, DataPagamento);
        Regras.Limite(Destinatario, "Destinatário", 200); Regras.Limite(Observacao, "Observação");
    }
}
public record Compromisso(Guid Id, string? Titulo, string? Categoria, DateOnly? Data, TimeOnly? HoraInicio, TimeOnly? HoraFim, string? Local, string? Responsavel, string? Descricao, string? Observacoes, bool Importante) : IComando
{
    public void Validar()
    {
        Regras.Id(Id); Regras.Texto(Titulo, "Título"); Regras.Um(Categoria, "Categoria", "IGREJA", "CHACARA", "CRL", "GERAIS");
        Regras.Exigir(Data is not null, "Informe a data.");
        Regras.Exigir(HoraFim is null || (HoraInicio is not null && HoraFim >= HoraInicio), "O horário final deve ser depois do horário inicial.");
        Regras.Limite(Local, "Local", 200); Regras.Limite(Responsavel, "Responsável", 200); Regras.Limite(Descricao, "Descrição"); Regras.Limite(Observacoes, "Observações");
    }
}
public record Lidas(string[]? Chaves) : IComando
{
    public void Validar() => Regras.Exigir(Chaves is { Length: > 0 and <= 500 } && Chaves.All(c => c is { Length: > 0 and <= 120 }), "Lista de notificações inválida.");
}

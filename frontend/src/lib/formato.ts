export type Reg = Record<string, any>
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
export const dinheiro = (v: unknown) => brl.format(Number(v ?? 0))
export const numero = (v: unknown) => num.format(Number(v ?? 0))
/** 'AAAA-MM-DD' → 'DD/MM/AAAA' sem passar por fuso horário */
export const data = (d?: string | null) => d ? d.slice(0, 10).split('-').reverse().join('/') : '—'
export const dataHora = (d: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(d))
export const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const utc = (d: string) => new Date(d + 'T12:00:00Z')
export const iso = (d: Date) => d.toISOString().slice(0, 10)
export const somarDias = (d: string, n: number) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return iso(x) }
export const diaSemana = (d: string) => utc(d).getUTCDay()
export const inicioMes = (d: string) => d.slice(0, 8) + '01'
export const fimMes = (d: string) => { const [a, m] = d.split('-').map(Number); return iso(new Date(Date.UTC(a, m, 0, 12))) }
export const somarMeses = (d: string, n: number) => { const [a, m] = d.split('-').map(Number); return iso(new Date(Date.UTC(a, m - 1 + n, 1, 12))) }
const fmt = (o: Intl.DateTimeFormatOptions) => (d: string) => new Intl.DateTimeFormat('pt-BR', { ...o, timeZone: 'UTC' }).format(utc(d))
export const mesCurto = (d: string) => fmt({ month: 'short' })(d).replace('.', '')
export const mesAno = fmt({ month: 'long', year: 'numeric' })
export const dataExtensa = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
export const semanaCurta = (d: string) => fmt({ weekday: 'short' })(d).replace('.', '')
/** Soma em centavos inteiros (sem erro de ponto flutuante) */
export const somar = (l: Reg[], campo: string) => l.reduce((t, x) => t + Math.round(Number(x[campo]) * 100), 0) / 100
export const plural = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`

export const SITUACAO: Record<string, [string, string]> = {
  CONFIRMADA: ['Confirmada', 'ok'], ESTORNADA: ['Estornada', 'apagado'], CANCELADA: ['Cancelada', 'apagado'], CANCELADO: ['Cancelado', 'apagado'],
  PREVISTA: ['Prevista', 'neutro'], PAGA: ['Paga', 'ok'], VENCIDA: ['Vencida', 'perigo'], ATRASADA: ['Atrasada', 'perigo'], PARCIAL: ['Paga em parte', 'aviso'],
  EM_ELABORACAO: ['Em elaboração', 'neutro'], AGUARDANDO_APROVACAO: ['Aguardando aprovação', 'aviso'], APROVADO: ['Aprovado', 'ok'], REJEITADO: ['Rejeitado', 'perigo'],
  EM_EXECUCAO: ['Em execução', 'ok'], CONCLUIDO: ['Concluído', 'neutro'], AGENDADO: ['Agendado', 'aviso'], REALIZADO: ['Realizado', 'ok'], ATIVO: ['Ativo', 'ok'], DESLIGADO: ['Desligado', 'apagado'],
}
export const CATEGORIA_CRL: Record<string, string> = { ENERGIA: 'Energia elétrica', COMBUSTIVEL: 'Combustível para doações', OPERACIONAL: 'Despesa operacional', SALARIO: 'Salário do colaborador', DIRETO_JOSE: 'Pagamento direto ao Pr. José', OUTROS: 'Outros pagamentos' }
export const CATEGORIA_AGENDA: Record<string, string> = { IGREJA: 'Igreja', CHACARA: 'Chácara', CRL: 'CRL', GERAIS: 'Gerais' }

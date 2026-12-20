'use client'
import { useApi } from '@/lib/api'
import { dinheiro, mesAno, numero, plural } from '@/lib/formato'
import { Bloco, Carregando, Erro, Numero, Titulo } from '@/ui/base'

export default function Crl() {
  const { dados: r, erro, carregando, tentar } = useApi('/crl/resumo')
  if (carregando) return <Carregando />
  if (!r) return <Erro texto={erro!} tentar={tentar} />
  return <><Titulo sub={`Caminho de Retorno ao Lar, ${mesAno(r.ini)}`}>CRL</Titulo>
    <div className="numeros"><Numero rotulo="Alunos ativos" texto={numero(r.ativos)} nota={`${plural(r.pagantes, 'pagante', 'pagantes')} e ${r.g5} G5`} href="/crl/alunos?status=ATIVO" /><Numero rotulo="Saldo" valor={r.saldo} nota="Entradas menos saídas pagas" /><Numero rotulo="Perto de completar o período" texto={numero(r.proximos_saida)} nota="Nos próximos 30 dias" tom={r.proximos_saida ? 'aviso' : ''} href="/crl/alunos?status=ATIVO" /></div>
    <Bloco titulo="Movimento do mês"><div className="numeros plano"><Numero rotulo="Entradas" valor={r.entradas} href="/crl/entradas" /><Numero rotulo="Saídas" valor={r.saidas} href="/crl/saidas?status=PAGA" /><Numero rotulo="Pago direto ao Pr. José" valor={r.direto_jose} nota="Já incluído nas entradas e nas saídas" /></div></Bloco>
    <Bloco titulo="A receber e a pagar"><div className="numeros plano"><Numero rotulo="Receita prevista no mês" valor={r.receita_prevista} nota="Mensalidades dos pagantes" href="/crl/mensalidades" /><Numero rotulo="Mensalidades pendentes" valor={r.pendentes} nota={plural(r.pendentes_qtd, 'parcela', 'parcelas') + ` até o fim do mês`} href="/crl/mensalidades" /><Numero rotulo="Mensalidades atrasadas" valor={r.atrasadas} nota={plural(r.atrasadas_qtd, 'parcela', 'parcelas')} tom={r.atrasadas_qtd ? 'perigo' : ''} href="/crl/mensalidades?status=ATRASADA" /><Numero rotulo="Despesas previstas" valor={r.despesas_previstas} nota={r.vencidas_qtd ? plural(r.vencidas_qtd, 'vencida', 'vencidas') : 'Nenhuma vencida'} tom={r.vencidas_qtd ? 'perigo' : ''} href="/crl/saidas?status=PREVISTA,VENCIDA" /></div></Bloco></>
}

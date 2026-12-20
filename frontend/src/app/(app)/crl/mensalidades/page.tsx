'use client'
import { useFran } from '@/lib/sessao'
import { data, dinheiro } from '@/lib/formato'
import { Janela, Selo, Titulo } from '@/ui/base'
import { BotaoForm, NovaEntradaCrl } from '@/ui/lancar'
import { Detalhes, Lista } from '@/ui/lista'

export default function Pagina() {
  const fran = useFran()
  return <><Titulo>Mensalidades</Titulo><Lista rota="/crl/mensalidades" meses mesInicial soma="previsto" busca="Buscar aluno" situacoes={['ATRASADA,PARCIAL,PREVISTA', 'ATRASADA', 'PREVISTA', 'PARCIAL', 'PAGA', 'CANCELADA']} vazio="As mensalidades aparecem quando um aluno pagante é cadastrado."
    linha={x => ({ titulo: x.aluno, sub: `Parcela ${x.numero} · vence ${data(x.vencimento)}${x.pago > 0 && x.aberto > 0 ? ` · falta ${dinheiro(x.aberto)}` : ''}`, valor: dinheiro(x.valor), situacao: x.situacao, tom: x.situacao === 'CANCELADA' ? 'riscado' : '' })}
    abrir={(x, f) => <Janela titulo={x.aluno} onFechar={f}><p className="destaque">{dinheiro(x.valor)} <Selo s={x.situacao} /></p><Detalhes itens={[['Parcela', x.numero], ['Vencimento', data(x.vencimento)], ['Pago', dinheiro(x.pago)], ['Em aberto', x.situacao !== 'CANCELADA' && dinheiro(x.aberto)], ['Motivo do cancelamento', x.cancelada_motivo]]} />{fran && ['ATRASADA', 'PREVISTA', 'PARCIAL'].includes(x.situacao) && <div className="rodape"><BotaoForm rotulo="Registrar pagamento" form={g => <NovaEntradaCrl x={x} onFechar={g} />} /></div>}</Janela>} /></>
}

'use client'
import { Plus } from 'lucide-react'
import { useFran } from '@/lib/sessao'
import { data, dinheiro } from '@/lib/formato'
import { Janela, Selo, Titulo } from '@/ui/base'
import { BotaoForm, FormEstorno, NovaEntrada } from '@/ui/lancar'
import { Detalhes, Historico, Lista } from '@/ui/lista'

export default function Pagina() {
  const fran = useFran()
  return <><Titulo acao={fran && <BotaoForm rotulo="Nova entrada" icone={<Plus aria-hidden />} form={f => <NovaEntrada onFechar={f} />} />}>Entradas</Titulo>
    <Lista rota="/igreja/entradas" meses mesInicial soma="total" situacoes={['CONFIRMADA', 'ESTORNADA']} busca="Buscar observação" vazio={fran ? 'Nenhuma entrada registrada. Use “Nova entrada” para começar.' : 'Nenhuma entrada registrada.'}
      linha={x => ({ titulo: x.observacao || 'Entrada', sub: data(x.data), valor: dinheiro(x.valor), situacao: x.situacao === 'ESTORNADA' ? x.situacao : undefined, tom: x.situacao === 'ESTORNADA' ? 'riscado' : '' })}
      abrir={(x, f) => <Janela titulo="Entrada" onFechar={f}><p className="destaque">{dinheiro(x.valor)} <Selo s={x.situacao} /></p><Detalhes itens={[['Data', data(x.data)], ['Observação', x.observacao], ['Motivo do estorno', x.estorno_motivo]]} />
        <div className="rodape"><Historico tipo="igreja-entradas" id={x.id} />{fran && x.situacao === 'CONFIRMADA' && <BotaoForm classe="botao perigo claro" rotulo="Estornar" form={g => <FormEstorno tipo="IGREJA_ENTRADA" x={x} onFechar={() => { g(); }} />} />}</div></Janela>} /></>
}

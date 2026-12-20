'use client'
import { Plus } from 'lucide-react'
import { useFran } from '@/lib/sessao'
import { data, dinheiro } from '@/lib/formato'
import { Janela, Selo, Titulo } from '@/ui/base'
import { BotaoForm, FormEstorno, NovaEntradaCrl } from '@/ui/lancar'
import { Detalhes, Historico, Lista } from '@/ui/lista'

export default function Pagina() {
  const fran = useFran()
  return <><Titulo acao={fran && <BotaoForm rotulo="Nova entrada" icone={<Plus aria-hidden />} form={f => <NovaEntradaCrl onFechar={f} />} />}>Entradas</Titulo><Lista rota="/crl/entradas" meses mesInicial soma="total" situacoes={['CONFIRMADA', 'ESTORNADA']} busca="Buscar aluno, origem ou descrição" vazio="Nenhuma entrada registrada."
    linha={x => ({ titulo: x.origem, sub: `${data(x.data)} · ${x.descricao}${x.direto_jose ? ' · pago direto ao Pr. José' : ''}`, valor: dinheiro(x.valor), situacao: x.situacao === 'ESTORNADA' ? x.situacao : undefined, tom: x.situacao === 'ESTORNADA' ? 'riscado' : '' })}
    abrir={(x, f) => <Janela titulo={x.origem} onFechar={f}><p className="destaque">{dinheiro(x.valor)} <Selo s={x.situacao} /></p>{x.direto_jose && <p className="nota">Pago diretamente ao Pr. José. Há uma saída do mesmo valor registrada junto.</p>}<Detalhes itens={[['Data', data(x.data)], ['Descrição', x.descricao], ['Observação', x.observacao], ['Motivo do estorno', x.estorno_motivo]]} />
      <div className="rodape"><Historico tipo="crl-entradas" id={x.id} />{fran && x.situacao === 'CONFIRMADA' && <BotaoForm classe="botao perigo claro" rotulo="Estornar" form={g => <FormEstorno tipo="CRL_ENTRADA" x={x} onFechar={g} />} />}</div></Janela>} /></>
}

'use client'
import { Plus } from 'lucide-react'
import { useFran } from '@/lib/sessao'
import { CATEGORIA_CRL, data, dinheiro, type Reg } from '@/lib/formato'
import { Janela, Selo, Titulo } from './base'
import { BotaoForm, FormDespesa, FormDespesaCrl, FormEstorno, FormPagar } from './lancar'
import { Detalhes, Historico, Lista } from './lista'

export function Despesas({ crl }: { crl?: boolean }) {
  const fran = useFran(), Form = crl ? FormDespesaCrl : FormDespesa, rota = crl ? '/crl/despesas' : '/igreja/despesas', tipo = crl ? 'CRL_DESPESA' : 'IGREJA_DESPESA'
  const quando = (x: Reg) => x.status === 'PAGA' ? `Paga em ${data(x.data_pagamento)}` : x.vencimento ? `Vence em ${data(x.vencimento)}` : 'Sem vencimento'
  return <><Titulo acao={fran && <BotaoForm rotulo={crl ? 'Nova saída' : 'Nova despesa'} icone={<Plus aria-hidden />} form={f => <Form onFechar={f} />} />}>{crl ? 'Saídas' : 'Despesas'}</Titulo>
    <Lista rota={rota} meses soma="total" busca={crl ? 'Buscar descrição ou destinatário' : 'Buscar despesa'} situacoes={['PREVISTA,VENCIDA', 'PREVISTA', 'VENCIDA', 'PAGA', 'ESTORNADA', 'CANCELADA']} vazio={crl ? 'Nenhuma saída registrada.' : 'Nenhuma despesa registrada.'}
      linha={x => ({ titulo: x.descricao, sub: [quando(x), crl && x.categoria !== 'DIRETO_JOSE' && CATEGORIA_CRL[x.categoria] !== x.descricao && CATEGORIA_CRL[x.categoria], x.destinatario].filter(Boolean).join(' · '), valor: dinheiro(x.valor), situacao: x.situacao, tom: ['ESTORNADA', 'CANCELADA'].includes(x.situacao) ? 'riscado' : '' })}
      abrir={(x, f) => { const aberta = ['PREVISTA', 'VENCIDA'].includes(x.situacao); return <Janela titulo={x.descricao} onFechar={f}><p className="destaque">{dinheiro(x.valor)} <Selo s={x.situacao} /></p>
        {x.categoria === 'DIRETO_JOSE' && <p className="nota">Saída criada junto com a entrada do aluno, porque o valor foi pago diretamente ao Pr. José.</p>}
        <Detalhes itens={[['Tipo', crl && CATEGORIA_CRL[x.categoria]], ['Destinatário', x.destinatario], ['Lançamento', data(x.data_lancamento ?? x.data)], ['Vencimento', x.vencimento && data(x.vencimento)], ['Pago em', x.data_pagamento && data(x.data_pagamento)], ['Observações', x.observacoes ?? x.observacao], ['Motivo', x.estorno_motivo]]} />
        <div className="rodape"><Historico tipo={crl ? 'crl-despesas' : 'igreja-despesas'} id={x.id} />{fran && aberta && <><BotaoForm classe="botao perigo claro" rotulo="Cancelar" form={g => <FormEstorno previsto tipo={tipo} x={x} onFechar={g} />} /><BotaoForm classe="botao claro" rotulo="Editar" form={g => <Form x={x} onFechar={g} />} /><BotaoForm rotulo="Registrar pagamento" form={g => <FormPagar rota={rota} x={x} onFechar={g} />} /></>}
          {fran && x.situacao === 'PAGA' && <BotaoForm classe="botao perigo claro" rotulo="Estornar" form={g => <FormEstorno tipo={tipo} x={x} onFechar={g} />} />}</div></Janela> }} /></>
}

'use client'
import { Plus } from 'lucide-react'
import { chamar } from '@/lib/api'
import { useEu } from '@/lib/sessao'
import { data, dataHora, dinheiro, hoje, type Reg } from '@/lib/formato'
import { Janela, Selo, Titulo } from '@/ui/base'
import { emTexto, Formulario } from '@/ui/formulario'
import { BotaoForm } from '@/ui/lancar'
import { Detalhes, Historico, Lista } from '@/ui/lista'

type F = { onFechar: () => void; x?: Reg }
const Form = ({ x, onFechar }: F) => <Formulario titulo={x ? 'Editar projeto' : 'Novo projeto'} onFechar={onFechar} sucesso="Projeto salvo." inicial={x ? { ...x, valor_estimado: emTexto(x.valor_estimado) } : { data_cadastro: hoje(), enviar: true }}
  enviar={v => x ? chamar('/igreja/projetos/' + x.id, v, 'PUT') : chamar('/igreja/projetos', v)} rodape={() => x?.valor_aprovado && ['APROVADO', 'EM_EXECUCAO'].includes(x.status) ? <p className="nota">Se o valor mudar, o projeto volta para aprovação do Pr. José.</p> : null} campos={[
    { n: 'nome', r: 'Nome do projeto', obr: true }, { n: 'valor_estimado', r: 'Valor estimado', t: 'dinheiro', obr: true }, { n: 'responsavel', r: 'Responsável ou grupo' }, { n: 'descricao', r: 'Descrição', t: 'area' }, { n: 'data_cadastro', r: 'Data de cadastro', t: 'data', meio: true, obr: true }, { n: 'prazo', r: 'Prazo desejado', t: 'data', meio: true }, { n: 'observacoes', r: 'Observações', t: 'area' },
    { n: 'enviar', r: 'Enviar para aprovação do Pr. José', t: 'sim', se: () => !x || ['EM_ELABORACAO', 'REJEITADO'].includes(x.status) }]} />
const Decidir = ({ x, onFechar, ok }: F & { ok: boolean }) => <Formulario titulo={ok ? 'Aprovar projeto' : 'Rejeitar projeto'} perigo={!ok} botao={ok ? 'Aprovar' : 'Rejeitar'} sucesso={ok ? 'Projeto aprovado.' : 'Projeto rejeitado.'} onFechar={onFechar} enviar={v => chamar(`/igreja/projetos/${x!.id}/decisao`, { decisao: ok ? 'APROVADO' : 'REJEITADO', valor: x!.valor_estimado, observacao: v.observacao })}
  rodape={() => <p className="nota">{ok ? `${dinheiro(x!.a_pagar)} ficam reservados para “${x!.nome}” e saem do saldo livre.` : `“${x!.nome}”, ${dinheiro(x!.valor_estimado)}.`}</p>} campos={[{ n: 'observacao', r: 'Recado para a Fran', t: 'area' }]} />
const Pagar = ({ x, onFechar }: F) => <Formulario titulo="Pagamento do projeto" botao="Registrar pagamento" sucesso="Pagamento registrado." onFechar={onFechar} inicial={{ data: hoje() }} enviar={v => chamar(`/igreja/projetos/${x!.id}/pagamentos`, v)} campos={[{ n: 'valor', r: 'Valor pago', t: 'dinheiro', obr: true, dica: `Falta pagar ${dinheiro(x!.a_pagar)}` }, { n: 'data', r: 'Data', t: 'data', obr: true, max: hoje() }, { n: 'observacao', r: 'Observação' }]} />
const Mudar = ({ x, onFechar, para, titulo, nota }: F & { para: string; titulo: string; nota: string }) => <Formulario titulo={titulo} botao="Confirmar" sucesso="Situação atualizada." onFechar={onFechar} campos={[]} rodape={() => <p className="nota">{nota}</p>} enviar={() => chamar(`/igreja/projetos/${x!.id}/status`, { status: para })} />

export default function Pagina() {
  const eu = useEu(), fran = eu.perfil === 'GESTORA'
  return <><Titulo acao={fran && <BotaoForm rotulo="Novo projeto" icone={<Plus aria-hidden />} form={f => <Form onFechar={f} />} />}>Projetos e melhorias</Titulo>
    <Lista rota="/igreja/projetos" soma="total" busca="Buscar projeto ou responsável" situacoes={['AGUARDANDO_APROVACAO', 'APROVADO,EM_EXECUCAO', 'EM_ELABORACAO', 'REJEITADO', 'CONCLUIDO']} vazio="Nenhum projeto cadastrado."
      linha={x => ({ titulo: x.nome, sub: [x.responsavel, x.pago > 0 && `pago ${dinheiro(x.pago)}`, x.prazo && `prazo ${data(x.prazo)}`].filter(Boolean).join(' · '), valor: dinheiro(x.valor_estimado), situacao: x.status })}
      abrir={(x, f) => { const st = x.status, total = x.valor_aprovado ?? x.valor_estimado; return <Janela titulo={x.nome} onFechar={f}><p className="destaque">{dinheiro(x.valor_estimado)} <Selo s={st} /></p>
        {x.valor_aprovado !== null && <><div className="tres"><div><span>Valor total</span><b>{dinheiro(total)}</b></div><div><span>Pago</span><b>{dinheiro(x.pago)}</b></div><div><span>Saldo a pagar</span><b>{dinheiro(x.a_pagar)}</b></div></div><span className="meta"><i style={{ width: Math.min(100, x.pago / total * 100) + '%' }} /></span></>}
        <Detalhes itens={[['Responsável ou grupo', x.responsavel], ['Descrição', x.descricao], ['Cadastro', data(x.data_cadastro)], ['Prazo desejado', x.prazo && data(x.prazo)], ['Reservado no caixa', x.reservado > 0 && dinheiro(x.reservado)], ['Observações', x.observacoes]]} />
        {x.pagamentos && <><h3>Pagamentos</h3><ul className="mini">{x.pagamentos.map((p: Reg) => <li key={p.id}><span>{data(p.data)}{p.observacao && ` · ${p.observacao}`}</span><b className={p.estornado ? 'riscado' : ''}>{dinheiro(p.valor)}</b></li>)}</ul></>}
        {x.decisoes && <><h3>Decisões do Pr. José</h3><ul className="mini">{x.decisoes.map((p: Reg, i: number) => <li key={i}><span>{p.decisao === 'APROVADO' ? 'Aprovado' : 'Rejeitado'} em {dataHora(p.em)}{p.observacao && `: ${p.observacao}`}</span><b>{dinheiro(p.valor)}</b></li>)}</ul></>}
        <div className="rodape"><Historico tipo="projetos" id={x.id} />
          {!fran && st === 'AGUARDANDO_APROVACAO' && <><BotaoForm classe="botao perigo claro" rotulo="Rejeitar" form={g => <Decidir x={x} ok={false} onFechar={g} />} /><BotaoForm rotulo="Aprovar" form={g => <Decidir x={x} ok onFechar={g} />} /></>}
          {fran && st !== 'CONCLUIDO' && <BotaoForm classe="botao claro" rotulo="Editar" form={g => <Form x={x} onFechar={g} />} />}
          {fran && st === 'EM_ELABORACAO' && <BotaoForm rotulo="Enviar para aprovação" form={g => <Mudar x={x} para="AGUARDANDO_APROVACAO" titulo="Enviar para aprovação" nota="O Pr. José verá o projeto na tela inicial dele." onFechar={g} />} />}
          {fran && st === 'APROVADO' && <BotaoForm classe="botao claro" rotulo="Iniciar execução" form={g => <Mudar x={x} para="EM_EXECUCAO" titulo="Iniciar execução" nota="O valor continua reservado até ser pago." onFechar={g} />} />}
          {fran && st === 'EM_EXECUCAO' && <BotaoForm classe="botao claro" rotulo="Concluir" form={g => <Mudar x={x} para="CONCLUIDO" titulo="Concluir projeto" nota={x.a_pagar > 0 ? `Ainda há ${dinheiro(x.a_pagar)} a pagar. Ao concluir, essa reserva é liberada para o saldo livre.` : 'Todo o valor aprovado já foi pago.'} onFechar={g} />} />}
          {fran && ['APROVADO', 'EM_EXECUCAO'].includes(st) && x.a_pagar > 0 && <BotaoForm rotulo="Registrar pagamento" form={g => <Pagar x={x} onFechar={g} />} />}</div></Janela> }} /></>
}

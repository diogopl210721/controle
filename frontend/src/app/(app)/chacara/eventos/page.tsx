'use client'
import { Plus } from 'lucide-react'
import { chamar } from '@/lib/api'
import { useFran } from '@/lib/sessao'
import { data, dinheiro, plural, type Reg } from '@/lib/formato'
import { Janela, Selo, Titulo } from '@/ui/base'
import { FormEvento } from '@/ui/evento'
import { Formulario } from '@/ui/formulario'
import { BotaoForm } from '@/ui/lancar'
import { Detalhes, Historico, Lista } from '@/ui/lista'

const periodo = (x: Reg) => x.data_inicial === x.data_final ? data(x.data_inicial) : `${data(x.data_inicial)} a ${data(x.data_final)}`
export default function Pagina() {
  const fran = useFran()
  return <><Titulo acao={fran && <BotaoForm rotulo="Novo evento" icone={<Plus aria-hidden />} form={f => <FormEvento onFechar={f} />} />}>Retiros e eventos</Titulo>
    <Lista rota="/chacara/eventos" meses soma="receita" situacoes={['AGENDADO', 'REALIZADO', 'CANCELADO']} busca="Buscar evento, grupo ou responsável" vazio="Nenhum evento cadastrado."
      linha={x => ({ titulo: x.nome, sub: `${periodo(x)} · ${plural(x.participantes, 'participante', 'participantes')}${x.grupo ? ' · ' + x.grupo : ''}`, valor: dinheiro(x.receita), situacao: x.situacao, tom: x.cancelado_em ? 'riscado' : '' })}
      abrir={(x, f) => <Janela titulo={x.nome} onFechar={f}><p className="destaque">{plural(x.participantes, 'participante', 'participantes')} <Selo s={x.situacao} /></p>
        <div className="tres"><div><span>Receita</span><b>{dinheiro(x.receita)}</b></div><div><span>José</span><b>{dinheiro(x.total_jose)}</b></div><div><span>Fran</span><b>{dinheiro(x.total_fran)}</b></div></div>
        <Detalhes itens={[['Período', periodo(x)], ['Grupo ou igreja', x.grupo], ['Responsável', x.responsavel], ['Alimentação', x.alimentacao ? 'Incluída' : 'Não incluída'], ['Preço por participante', dinheiro(x.preco)], ['Distribuição por participante', `José ${dinheiro(x.valor_jose)} · Fran ${dinheiro(x.valor_fran)}`], ['Observações', x.observacoes], ['Motivo do cancelamento', x.cancelado_motivo]]} />
        <div className="rodape"><Historico tipo="eventos" id={x.id} />{fran && !x.cancelado_em && <><BotaoForm classe="botao perigo claro" rotulo="Cancelar" form={g => <Formulario titulo="Cancelar evento" perigo botao="Cancelar evento" sucesso="Evento cancelado." onFechar={g} campos={[{ n: 'motivo', r: 'Motivo', obr: true, dica: 'O evento deixa de contar nas metas e continua no histórico.' }]} enviar={v => chamar(`/chacara/eventos/${x.id}/cancelar`, { motivo: v.motivo })} />} />
          <BotaoForm classe="botao claro" rotulo="Editar" form={g => <FormEvento x={x} onFechar={g} />} /><BotaoForm rotulo="Atualizar participantes" form={g => <Formulario titulo="Participantes" onFechar={g} sucesso="Quantidade atualizada." inicial={{ participantes: String(x.participantes) }} campos={[{ n: 'participantes', r: 'Quantidade de participantes', t: 'inteiro', obr: true }]} enviar={v => chamar(`/chacara/eventos/${x.id}/participantes`, { participantes: Number(v.participantes) })} />} /></>}</div></Janela>} /></>
}

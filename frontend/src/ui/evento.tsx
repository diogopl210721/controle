'use client'
import { chamar, useApi } from '@/lib/api'
import { dinheiro, hoje, type Reg } from '@/lib/formato'
import { emTexto, Formulario } from './formulario'

const cent = (v: unknown) => Math.round(Number(v || 0) * 100)
export function FormEvento({ onFechar, x }: { onFechar: () => void; x?: Reg }) {
  const c = useApi('/config').dados
  if (!c) return null
  return <Formulario titulo={x ? 'Editar evento' : 'Novo retiro ou evento'} onFechar={onFechar} sucesso="Evento salvo." enviar={v => x ? chamar('/chacara/eventos/' + x.id, v, 'PUT') : chamar('/chacara/eventos', v)}
    inicial={x ? { ...x, preco: emTexto(x.preco), valor_jose: emTexto(x.valor_jose), valor_fran: emTexto(x.valor_fran) } : { data_inicial: hoje(), data_final: hoje(), participantes: '', preco: emTexto(c.chacara_preco), valor_jose: emTexto(c.chacara_valor_jose), valor_fran: emTexto(c.chacara_valor_fran) }}
    aoMudar={(n, v) => n === 'data_inicial' && v.data_final < v.data_inicial ? { ...v, data_final: v.data_inicial } : v}
    rodape={v => { const q = Number(v.participantes || 0), resto = cent(v.preco) - cent(v.valor_jose) - cent(v.valor_fran); return <p className={resto < 0 ? 'nota perigo' : 'nota'}>{resto < 0 ? 'José e Fran somam mais do que o preço por participante.' : <>{q} × {dinheiro(v.preco)} = <b>{dinheiro(q * cent(v.preco) / 100)}</b><br />José {dinheiro(q * cent(v.valor_jose) / 100)} · Fran {dinheiro(q * cent(v.valor_fran) / 100)}{resto > 0 && <> · Outros custos {dinheiro(q * resto / 100)}</>}</>}</p> }}
    campos={[{ n: 'nome', r: 'Nome do retiro ou evento', obr: true }, { n: 'grupo', r: 'Grupo ou igreja responsável' }, { n: 'data_inicial', r: 'Data inicial', t: 'data', obr: true, meio: true }, { n: 'data_final', r: 'Data final', t: 'data', obr: true, meio: true }, { n: 'responsavel', r: 'Responsável' }, { n: 'participantes', r: 'Quantidade de participantes', t: 'inteiro', obr: true },
      { n: 'alimentacao', r: 'Inclui alimentação', t: 'sim' }, { n: 'preco', r: 'Preço por participante', t: 'dinheiro', obr: true }, { n: 'valor_jose', r: 'José, por participante', t: 'dinheiro', obr: true, meio: true }, { n: 'valor_fran', r: 'Fran, por participante', t: 'dinheiro', obr: true, meio: true }, { n: 'observacoes', r: 'Observações', t: 'area' }]} />
}

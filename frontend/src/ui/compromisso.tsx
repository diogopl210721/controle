'use client'
import { chamar } from '@/lib/api'
import { CATEGORIA_AGENDA, hoje, type Reg } from '@/lib/formato'
import { Formulario } from './formulario'

export const FormCompromisso = ({ onFechar, x, dia }: { onFechar: () => void; x?: Reg; dia?: string }) => <Formulario titulo={x ? 'Editar compromisso' : 'Novo compromisso'} onFechar={onFechar} sucesso="Compromisso salvo."
  inicial={x ?? { data: dia ?? hoje(), categoria: 'IGREJA' }} enviar={v => x ? chamar('/agenda/' + x.id, v, 'PUT') : chamar('/agenda', v)} campos={[
    { n: 'titulo', r: 'Título', obr: true }, { n: 'categoria', r: 'Categoria', t: 'opcoes', obr: true, op: Object.entries(CATEGORIA_AGENDA) }, { n: 'data', r: 'Data', t: 'data', obr: true }, { n: 'hora_inicio', r: 'Início', t: 'hora', meio: true }, { n: 'hora_fim', r: 'Fim', t: 'hora', meio: true },
    { n: 'local', r: 'Local' }, { n: 'responsavel', r: 'Responsável' }, { n: 'descricao', r: 'Descrição', t: 'area' }, { n: 'observacoes', r: 'Observações', t: 'area' }, { n: 'importante', r: 'Compromisso importante', t: 'sim', dica: 'Aparece na tela inicial com antecedência e avisa sete dias antes.' }]} />

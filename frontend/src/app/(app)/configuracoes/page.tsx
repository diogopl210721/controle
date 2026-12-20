'use client'
import { chamar, useApi } from '@/lib/api'
import { useFran } from '@/lib/sessao'
import { data, dinheiro, hoje, numero } from '@/lib/formato'
import { Bloco, Carregando, Erro, Titulo } from '@/ui/base'
import { emTexto, Formulario } from '@/ui/formulario'
import { BotaoForm } from '@/ui/lancar'
import { Detalhes } from '@/ui/lista'

export default function Config() {
  const { dados: c, erro, carregando, tentar } = useApi('/config'), fran = useFran()
  if (carregando) return <Carregando />
  if (!c) return <Erro texto={erro!} tentar={tentar} />
  return <><Titulo>Configurações</Titulo><div className="colunas">
    <Bloco titulo="Saldo inicial da igreja"><Detalhes itens={[['Valor', c.igreja_saldo_inicial === null ? 'Ainda não informado' : dinheiro(c.igreja_saldo_inicial)], ['Na data', c.igreja_saldo_inicial_data && data(c.igreja_saldo_inicial_data)]]} /><p className="nada">Use o saldo do dia em que o sistema começa a ser usado e lance só os movimentos depois dessa data.</p>
      {fran && <BotaoForm classe="botao claro" rotulo={c.igreja_saldo_inicial === null ? 'Informar saldo' : 'Alterar'} form={f => <Formulario titulo="Saldo inicial da igreja" onFechar={f} sucesso="Saldo inicial salvo." inicial={{ igreja_saldo_inicial: emTexto(c.igreja_saldo_inicial), igreja_saldo_inicial_data: c.igreja_saldo_inicial_data ?? hoje() }} enviar={v => chamar('/config/saldo-inicial', v, 'PUT')} campos={[{ n: 'igreja_saldo_inicial', r: 'Saldo', t: 'dinheiro', obr: true }, { n: 'igreja_saldo_inicial_data', r: 'Data', t: 'data', obr: true, max: hoje() }]} />} />}</Bloco>
    <Bloco titulo="Padrão dos eventos da chácara"><Detalhes itens={[['Preço por participante', dinheiro(c.chacara_preco)], ['Para José', dinheiro(c.chacara_valor_jose)], ['Para Fran', dinheiro(c.chacara_valor_fran)], ['Meta anual', numero(c.chacara_meta_anual) + ' participações'], ['Meta mensal', `${c.chacara_meta_eventos_mes} eventos`]]} /><p className="nada">Mudar o padrão vale só para os próximos eventos. Os já cadastrados mantêm seus valores.</p>
      {fran && <BotaoForm classe="botao claro" rotulo="Alterar" form={f => <Formulario titulo="Padrão dos eventos" onFechar={f} sucesso="Padrão salvo." inicial={{ chacara_preco: emTexto(c.chacara_preco), chacara_valor_jose: emTexto(c.chacara_valor_jose), chacara_valor_fran: emTexto(c.chacara_valor_fran) }} enviar={v => chamar('/config/chacara', v, 'PUT')} campos={[{ n: 'chacara_preco', r: 'Preço por participante', t: 'dinheiro', obr: true }, { n: 'chacara_valor_jose', r: 'Para José', t: 'dinheiro', obr: true, meio: true }, { n: 'chacara_valor_fran', r: 'Para Fran', t: 'dinheiro', obr: true, meio: true }]} />} />}</Bloco></div></>
}

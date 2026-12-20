"""Teste de tela com os dois perfis. Requer testes/subir.sh e o site em localhost:3000."""
import re, sys
from playwright.sync_api import sync_playwright, expect
U='http://localhost:3000'; SAIDA=sys.argv[1] if len(sys.argv)>1 else '/tmp/t'
erros=[]
def abrir(b,w,h,cel=False):
    c=b.new_context(viewport={'width':w,'height':h},locale='pt-BR',timezone_id='America/Sao_Paulo',device_scale_factor=1,is_mobile=cel,has_touch=cel,accept_downloads=True); g=c.new_page()
    g.on('pageerror',lambda e:erros.append('JS '+str(e))); g.on('console',lambda m:erros.append('console '+m.text) if m.type=='error' else None); g.set_default_timeout(10000); return g
def entrar(g,fone,senha,nova=None):
    g.goto(U); g.wait_for_url('**/entrar'); g.fill('#fone',fone); g.fill('#senha',senha); g.click('text="Entrar"')
    if nova:
        g.wait_for_url('**/senha'); g.goto(U+'/igreja'); g.wait_for_url('**/senha'); g.fill('#a',nova); g.fill('#b',nova); g.click('text="Salvar senha"')
    g.wait_for_selector('.saudacao')
def foto(g,n): g.wait_for_timeout(350); assert not g.evaluate('document.documentElement.scrollWidth>innerWidth+1'), 'estouro lateral '+n; g.screenshot(path=f'{SAIDA}/{n}.png',full_page=True)
def form(g,campos,botao):
    d=g.locator('dialog[open]').last
    for k,v in campos.items():
        e=d.locator(f'[name="{k}"]')
        if e.evaluate('x=>x.tagName')=='SELECT': e.select_option(v)
        else: e.fill(v)
    d.get_by_role('button',name=botao,exact=True).click(); 
def ok(g,t): expect(g.locator('.avisos')).to_contain_text(t)
with sync_playwright() as p:
    b=p.chromium.launch(); f=abrir(b,390,844,True)
    f.goto(U); f.wait_for_url('**/entrar'); foto(f,'01-entrar'); f.fill('#fone','11900000002'); f.fill('#senha','errada'); f.click('text="Entrar"'); expect(f.locator('.erro')).to_contain_text('incorretos')
    erros.clear(); entrar(f,'11900000002','teste','senha-da-fran'); foto(f,'02-fran-vazio')
    f.goto(U+'/configuracoes'); f.click('text="Informar saldo"'); form(f,{'igreja_saldo_inicial':'1000000'},'Salvar'); ok(f,'Saldo inicial')
    f.goto(U); f.click('text="Entrada da igreja"'); d=f.locator('dialog[open]'); d.locator('[name=valor]').press_sequentially('350050'); foto(f,'03-nova-entrada'); form(f,{'observacao':'Culto de domingo'},'Salvar'); ok(f,'Entrada registrada'); expect(f.locator('.area').first).to_contain_text('13.500,50')
    f.click('text="Despesa da igreja"'); form(f,{'descricao':'Conta de luz','valor':'48090','vencimento':'2026-12-10'},'Salvar'); ok(f,'Despesa salva')
    f.click('text="Evento da chácara"'); f.wait_for_selector('dialog [name=nome]'); form(f,{'nome':'Retiro de jovens','grupo':'Igreja parceira','data_inicial':'2026-12-12','data_final':'2026-12-13','participantes':'80'},'Voltar'); 
    f.click('text="Evento da chácara"'); f.wait_for_selector('dialog [name=nome]'); d=f.locator('dialog[open]'); d.locator('[name=participantes]').fill('80'); expect(d).to_contain_text('5.600,00'); expect(d).to_contain_text('2.000,00'); foto(f,'04-evento'); form(f,{'nome':'Retiro de jovens','grupo':'Igreja parceira','data_inicial':'2026-12-12','data_final':'2026-12-13'},'Salvar'); ok(f,'Evento salvo')
    f.click('text="Compromisso"'); form(f,{'titulo':'Reunião de liderança','hora_inicio':'19:30','hora_fim':'21:00','local':'Templo'},'Salvar'); ok(f,'Compromisso salvo')
    f.goto(U+'/igreja/projetos'); f.click('text="Novo projeto"'); form(f,{'nome':'Pintura do templo','valor_estimado':'400000','responsavel':'Grupo de homens'},'Salvar'); ok(f,'Projeto salvo')
    f.goto(U+'/crl/alunos'); f.click('text="Novo aluno"'); form(f,{'nome':'Aluno de teste','valor_mensal':'50000','data_entrada':'2026-11-05'},'Salvar'); ok(f,'Aluno salvo')
    f.goto(U+'/crl/entradas'); f.click('text="Nova entrada"'); f.wait_for_selector('dialog [name=aluno_id]'); d=f.locator('dialog[open]'); d.locator('[name=aluno_id]').select_option(label='Aluno de teste'); assert d.locator('[name=valor]').input_value()=='500,00'; d.get_by_text('Foi pago diretamente').click(); foto(f,'05-direto-jose'); form(f,{},'Salvar'); ok(f,'Entrada registrada')
    f.goto(U+'/crl/saidas'); expect(f.locator('.linhas')).to_contain_text('Pagamento direto ao Pr. José'); f.goto(U+'/crl/alunos'); f.click('text="Aluno de teste"'); f.wait_for_selector('.mini li'); foto(f,'06-aluno')
    f.goto(U+'/igreja/despesas'); f.click('text="Conta de luz"'); f.click('text="Registrar pagamento"'); form(f,{},'Confirmar pagamento'); ok(f,'Pagamento'); expect(f.locator('.destaque')).to_contain_text('Paga'); f.click('text="Ver histórico"'); expect(f.locator('.historico')).to_contain_text('Prevista → Paga'); foto(f,'07-historico')
    j=abrir(b,390,844,True); entrar(j,'(11) 90000-0001','teste','senha-do-jose'); foto(j,'08-jose-inicio'); assert j.locator('.atalhos').count()==0
    j.locator('.pendencias a',has_text='aguardando').click(); j.click('text="Pintura do templo"'); assert j.get_by_role('button',name='Editar').count()==0; j.get_by_role('button',name='Aprovar').click(); foto(j,'09-aprovar'); form(j,{'observacao':'Pode começar'},'Aprovar'); ok(j,'aprovado'); expect(j.locator('.tres')).to_contain_text('4.000,00')
    j.goto(U+'/igreja'); expect(j.locator('.livre')).to_contain_text('9.019,60'); foto(j,'10-igreja'); assert j.get_by_text('Nova entrada').count()==0
    for r,n in (('/chacara','11-chacara'),('/crl','12-crl'),('/agenda','13-agenda'),('/notificacoes','14-alertas'),('/relatorios','15-relatorios')): j.goto(U+r); j.wait_for_selector('h1'); j.wait_for_timeout(500); foto(j,n)
    k=abrir(b,1360,850); entrar(k,'11900000002','senha-da-fran'); foto(k,'20-inicio')
    for r,n in (('/igreja','21-igreja'),('/igreja/despesas','22-despesas'),('/igreja/simulacao','23-simulacao'),('/chacara','24-chacara'),('/crl','25-crl'),('/agenda','26-agenda'),('/configuracoes','28-config')):
        k.goto(U+r); k.wait_for_selector('h1'); 
        if 'simul' in r: k.fill('#v','250000'); k.click('button:has-text("Simular")'); expect(k.locator('.livre')).to_contain_text('10.519,60')
        k.wait_for_timeout(500); foto(k,n)
    k.goto(U+'/agenda'); k.click('text="Semana"'); k.wait_for_timeout(400); foto(k,'27-semana'); assert k.locator('.compromisso').count()>=1
    for m in ('Igreja','Chácara','CRL'):
        k.goto(U+'/relatorios'); k.locator('.alternar').get_by_text(m,exact=True).click(); k.wait_for_selector('.relatorio h2:has-text("%s")'%m); foto(k,'30-rel-'+m)
        for t in ('PDF','Excel'):
            with k.expect_download() as d: k.locator('.acoes').get_by_text(t,exact=True).click()
            d.value.save_as(f'{SAIDA}/{m}.{"pdf" if t=="PDF" else "xlsx"}'); k.wait_for_selector(f'.acoes >> text="{t}"')
    k.click('text="Sair"'); k.wait_for_url('**/entrar'); b.close()
print('erros no navegador:',erros); assert not erros; print('TELAS OK')

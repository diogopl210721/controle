# Decisões técnicas e regras

## Segurança
- **Autorização** vem só da tabela `ieq_usuarios`, com no máximo uma pessoa por perfil. O projeto Supabase atende outros sistemas, e ter conta nele não dá acesso a nada daqui.
- **Três barreiras**: a API confere o perfil, cada função de gravação confere de novo e o RLS bloqueia as tabelas. Não há permissão de escrita direta em nenhuma tabela `ieq_`.
- **A API não tem segredo do banco.** Ela repassa o token de quem está logado.
- **Telefone**: a API encontra a conta por uma função que exige um segredo. Dez erros seguidos bloqueiam o número por 10 minutos.
- **Senha provisória**: enquanto não for trocada, o banco nega todos os dados.

## Dinheiro
- `NUMERIC(14,2)` no banco e `decimal` na API.
- Nada é apagado. Estorno mantém o registro visível, com motivo, autor e data, e tira o valor dos saldos. Um lançamento efetivado não pode ser editado.
- Cada lançamento leva um identificador criado no aparelho. Reenviar por falha de internet não duplica.
- O estorno vale na data do lançamento original, para os totais do mês ficarem corretos.

## Igreja
- Saldo atual = saldo inicial + entradas − despesas pagas. Saldo livre = saldo atual − reservas.
- Reserva = valor aprovado − já pago. O pagamento de projeto gera uma única despesa: baixa o saldo e a reserva juntos.
- Mudar o valor de um projeto aprovado devolve para a decisão do Pr. José. A reserva anterior vale até lá.
- Concluir um projeto libera a reserva que sobrou.

## Chácara
- O evento conta como realizado a partir do último dia. Só os realizados entram na meta e nos valores apurados; os agendados aparecem à parte.
- José + Fran não podem passar do preço. A diferença, comum quando há alimentação, aparece como "Outros custos".
- Cada evento guarda preço e distribuição próprios.

## CRL
- São nove mensalidades, a primeira na data de entrada. Aceita pagamento parcial.
- Mudança de valor vale para as mensalidades sem pagamento que ainda vão vencer.
- "Cobrar a partir de" serve para quem já estava no programa antes do sistema.
- Pagamento direto ao Pr. José cria entrada e saída juntas, e o estorno de uma estorna a outra.
- O CRL não tem saldo inicial, porque a especificação não prevê: o saldo começa em zero.

## Alertas
Calculados na hora da consulta, então nunca ficam desatualizados. O banco guarda só o que cada um já leu.

# Guia de Testes - Funcionalidade de Pagamento

## 🧪 Casos de Teste

### Teste 1: Pagamento de Propina Pendente (Sem Multa)

**Cenário:** Aluno paga propina que ainda não venceu

**Passos:**
1. ✅ Login como aluno
2. ✅ Aceder a "Minhas Propinas"
3. ✅ Clicar "Pagar Agora" em propina com status "Pendente"
4. ✅ Verificar valores:
   - Valor Original aparece
   - Multa NÃO aparece ou é 0
   - Total = Valor Original
5. ✅ Escolher método de pagamento (ex: Multicaixa)
6. ✅ Preencher referência (ex: TEST123456)
7. ✅ Clicar "Confirmar Pagamento"
8. ✅ Verificar sucesso com detalhes corretos

**Resultado Esperado:**
- ✅ Pagamento registado
- ✅ Status muda para "Pago"
- ✅ Sem multa aplicada

---

### Teste 2: Pagamento de Propina Atrasada (Com Multa)

**Cenário:** Aluno paga propina que passou data de vencimento

**Passos:**
1. ✅ Login como aluno
2. ✅ Aceder a "Minhas Propinas"
3. ✅ Clicar "Pagar Agora" em propina com status "Atrasado"
4. ✅ Verificar valores:
   - **Valor Original** aparece
   - **Multa por Atraso (15%)** aparece em vermelho
   - **Total a Pagar** é maior (original + multa)
5. ✅ Escolher método (ex: Transferência)
6. ✅ Verificar instruções bancárias aparecem
7. ✅ Preencher referência
8. ✅ Confirmar pagamento
9. ✅ Verificar confirmação mostra multa aplicada

**Resultado Esperado:**
- ✅ Multa de 15% aplicada
- ✅ Total a pagar = Valor + Multa
- ✅ Pagamento registado com valor correto

---

### Teste 3: Tentar Pagar Propina Já Paga

**Cenário:** Aluno tenta pagar propina que já foi paga

**Passos:**
1. ✅ Login como aluno
2. ✅ Aceder a "Minhas Propinas"
3. ✅ Procurar propina com status "Pago"
4. ✅ Clicar em qualquer propina paga
5. ✅ Navegador redireciona para `/pagamento/{id}` dessa propina

**Resultado Esperado:**
- ✅ Mensagem "Propina Já Paga" aparece
- ✅ Ícone verde de confirmação
- ✅ Data de pagamento anterior mostrada
- ✅ Botão "Ver Minhas Propinas" disponível

---

### Teste 4: Validação de Referência Obrigatória

**Cenário:** Aluno tenta confirmar pagamento sem preencher referência

**Passos:**
1. ✅ Iniciar pagamento de qualquer propina
2. ✅ Escolher método no STEP 1
3. ✅ Chegar ao STEP 2
4. ✅ NÃO preencher o campo de referência
5. ✅ Tentar clicar "Confirmar Pagamento"

**Resultado Esperado:**
- ✅ Botão fica desabilitado (cinzento/opaco)
- ✅ Mensagem de validação aparece (opcional)
- ✅ Não permite enviar sem referência

---

### Teste 5: Navegação Entre Steps

**Cenário:** Aluno navega entre os 3 steps

**Passos:**
1. ✅ Iniciar pagamento
2. ✅ STEP 1: Escolher método
3. ✅ STEP 2: Clicar "Voltar"
4. ✅ Volta ao STEP 1
5. ✅ Escolher método diferente
6. ✅ STEP 2: Verificar novo método aparece
7. ✅ Preencher referência
8. ✅ Clicar "Confirmar Pagamento"
9. ✅ Chegar ao STEP 3

**Resultado Esperado:**
- ✅ Progress bar atualiza
- ✅ Steps navegáveis
- ✅ Dados mantidos durante navegação

---

### Teste 6: Métodos de Pagamento - Instruções Corretas

**Cenário:** Cada método mostra instruções apropriadas

#### Teste 6A: Multicaixa Express
1. ✅ Escolher "Multicaixa Express"
2. ✅ STEP 2 deve mostrar:
   - Passo 1-5 em texto
   - Entidade: 12345
   - Referência: ISPEKA{ID}

#### Teste 6B: Transferência Bancária
1. ✅ Escolher "Transferência Bancária"
2. ✅ STEP 2 deve mostrar:
   - Banco: BAI
   - IBAN: AO06 0040 0000 1234 5678 1012 3
   - Beneficiário

#### Teste 6C: Depósito Bancário
1. ✅ Escolher "Depósito Bancário"
2. ✅ STEP 2 deve mostrar:
   - Conta: 1234567810123
   - Qualquer agência BAI

#### Teste 6D: Pagamento Express
1. ✅ Escolher "Pagamento Express"
2. ✅ STEP 2 deve mostrar:
   - Código grande: *123*456*{ID}#

**Resultado Esperado:**
- ✅ Cada método mostra instruções corretas
- ✅ Dados dinâmicos funcionam (ID da propina)

---

### Teste 7: Histórico de Pagamentos

**Cenário:** Aluno verifica histórico após pagamento

**Passos:**
1. ✅ Efetuar pagamento com sucesso
2. ✅ Na confirmação, clicar "Ver Histórico"
3. ✅ Verificar:
   - Pagamento recente aparece na tabela
   - Mês correto
   - Valor correto
   - Método correto
   - Data correta
   - Status = Confirmado

**Resultado Esperado:**
- ✅ Pagamento visível no histórico
- ✅ Todos os dados corretos
- ✅ Mais recente no topo

---

### Teste 8: Admin NÃO tem acesso a Propinas

**Cenário:** Admin tenta acessar rotas de aluno

**Passos:**
1. ✅ Login como admin
2. ✅ Tentar acessar `/propinas` manualmente
3. ✅ Tentar acessar `/pagamento/1` manualmente
4. ✅ Tentar acessar `/historico` manualmente
5. ✅ Tentar acessar `/perfil` manualmente

**Resultado Esperado:**
- ✅ Cada acesso redireciona para `/`
- ✅ Admin não vê estas rotas no menu
- ✅ 403 ou redirecionamento automático

---

### Teste 9: Responsividade Mobile

**Cenário:** Testar em dispositivo mobile

**Passos:**
1. ✅ Abrir em mobile/tablet
2. ✅ Navegar para `/propinas`
3. ✅ Clicar "Pagar Agora"
4. ✅ Completar os 3 steps

**Verificar:**
- ✅ Layout ajusta para mobile
- ✅ Elementos não sobrepostos
- ✅ Botões são clicáveis (50px+)
- ✅ Texto legível
- ✅ Tabelas com scroll horizontal

---

### Teste 10: Múltiplos Pagamentos

**Cenário:** Aluno paga várias propinas em sequência

**Passos:**
1. ✅ Efetuar pagamento de propina 1
2. ✅ Voltar para propinas
3. ✅ Efetuar pagamento de propina 2
4. ✅ Verificar histórico

**Resultado Esperado:**
- ✅ Ambas aparecem no histórico
- ✅ Ambas marcadas como pagas
- ✅ Valores corretos individuais

---

## 🔍 Checklist de Funcionalidades

- [ ] STEP 1 mostra resumo correto
- [ ] STEP 1 tem 4 métodos disponíveis
- [ ] STEP 2 mostra instruções por método
- [ ] STEP 2 valida referência obrigatória
- [ ] STEP 3 mostra sucesso com detalhes
- [ ] Propina marcada como paga após pagamento
- [ ] Multa aplicada corretamente para atrasadas
- [ ] Histórico atualizado com novo pagamento
- [ ] Admin não acessa rotas de aluno
- [ ] Interface responsiva em mobile
- [ ] Botão volta funciona em todos os steps
- [ ] Progress bar atualiza nos steps
- [ ] Mensagens de erro aparecem se houver
- [ ] Loading spinner mostra durante processamento
- [ ] Cores corretas (verde/vermelho/amarelo)

---

## 🐛 Possíveis Bugs a Testar

| Bug | Como Testar | Esperado |
|-----|-------------|----------|
| Multa não calculada | Pagar propina após vencimento | Deve aplicar 15% |
| Status não atualiza | Pagar e refrescar página | Status = Pago |
| Referência vazia | Deixar vazio e clicar botão | Botão desabilitado |
| Admin acessa propinas | URL direta /propinas | Redirecionado |
| Propina paga 2x | Tentar pagar novamente | Alerta de já paga |
| Mobile esticado | Viewport mobile | Layout correto |

---

## 📊 Dados de Teste

### Aluno de Teste
- Email: `joao.silva@aluno.ISPEKA.ao`
- Senha: `password`
- Matrícula: `ISPEKA20240001`

### Admin de Teste
- Email: `admin@ISPEKA.ao`
- Senha: `Erro ao carregar dados do perfil.`

### Propinas de Teste
Usar as propinas inseridas automaticamente:
- Janeiro 2024 - PAGA
- Fevereiro 2024 - PAGA
- Março 2024 - PAGA
- Abril 2024 - PENDENTE
- Maio 2024 - PENDENTE
- Junho 2024 - ATRASADO (com multa)

---

## ✅ Checklist Final

Antes de fazer deploy:

- [ ] Todos os 10 testes passaram
- [ ] Sem erros no console do navegador
- [ ] Sem erros no console do servidor
- [ ] Sem warnings de validação React
- [ ] Interface funciona em mobile
- [ ] Interface funciona em desktop
- [ ] Dados são salvos corretamente
- [ ] Admin não tem acesso a rotas de aluno
- [ ] Mensagens em português
- [ ] Formatação monetária correta (AOA)

---

## 📝 Notas

- Os pagamentos não são processados realmente (é um sistema educacional)
- A referência é apenas registada para auditoria
- Todos os pagamentos recebem status "confirmado" imediatamente
- Multas são aplicadas automaticamente na apresentação do pagamento


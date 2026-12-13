# Guia de Pagamento de Propinas

## 📋 Funcionalidade Implementada

O sistema permite que alunos façam pagamento de propinas de forma simples e segura em **3 passos**.

---

## 🎯 Fluxo Completo

### **PASSO 1: Seleção de Método de Pagamento**

Quando o aluno clica em "Pagar Agora" numa propina, ele vê:

#### Resumo da Propina
- **Mês e Ano Letivo** - Qual propina está sendo paga
- **Data de Vencimento** - Quando a propina vencia
- **Valor Original** - Valor base da propina
- **Multa** - Se houver (15% por atraso)
- **Total a Pagar** - Valor final (propina + multa se houver)
- **Status** - Pendente ou Atrasado

#### Métodos de Pagamento Disponíveis

1. **💳 Multicaixa Express**
   - Pagamento via aplicativo mobile
   - Entidade: 12345
   - Referência: ISPEKA{ID}

2. **🏦 Transferência Bancária**
   - Banco: BAI
   - IBAN: AO06 0040 0000 1234 5678 1012 3
   - Beneficiário: Instituto Superior Politécnico Kalandula

3. **💰 Depósito Bancário**
   - Conta: 1234567810123
   - Qualquer agência BAI
   - Beneficiário: Instituto Superior Politécnico Kalandula

4. **📞 Pagamento Express**
   - Código USSD automático
   - Formato: *123*456*{ID}#

---

### **PASSO 2: Confirmar Pagamento**

Após escolher o método, o aluno:

1. **Vê as instruções** específicas do método escolhido
2. **Efetua o pagamento** usando o método selecionado
3. **Insere a referência** da transação (número da transação ou código)
4. **Confirma o pagamento** clicando no botão

#### Validações:
- Referência é obrigatória
- Botão fica desabilitado até preencher a referência
- Mostra o valor total a pagar no botão

---

### **PASSO 3: Confirmação de Sucesso**

Após confirmar, o aluno vê:

- ✅ Mensagem de sucesso
- 📋 Detalhes completos do pagamento:
  - Mês/Ano
  - Método de Pagamento
  - Valor da Propina
  - Multa (se houver)
  - Referência da Transação
  - Total Pago

- 📝 Próximos Passos:
  - Pagamento registrado no sistema
  - Comprovante será enviado por email
  - Propina marcada como paga

- 🔘 Opções:
  - Ver Histórico de Pagamentos
  - Voltar para Minhas Propinas

---

## 🛡️ Verificações de Segurança

### Backend (`/pagamentos/pagar`)
1. ✅ Autentica que é aluno (não admin)
2. ✅ Verifica se propina existe
3. ✅ Verifica se não foi paga antes
4. ✅ Aplica multa automaticamente se atrasado
5. ✅ Registra pagamento com data/hora
6. ✅ Atualiza status da propina para "pago"

### Frontend
1. ✅ Mostra alerta se propina já foi paga
2. ✅ Desabilita botão até preencher referência
3. ✅ Mostra spinner durante processamento
4. ✅ Valida campos obrigatórios

---

## 📊 Dados Armazenados

Quando um pagamento é efetuado:

```javascript
{
  propina_id: 4,
  valor: 45000.006750,  // Inclui multa se houver
  metodo_pagamento: "multicaixa",
  referencia: "123456789",
  data_pagamento: "2024-01-15 14:30:45",
  status: "confirmado"
}
```

---

## 🔄 Estados da Propina

| Estado | Descrição | Ação Disponível |
|--------|-----------|-----------------|
| **Pendente** | Não venceu ainda | Pagar Agora |
| **Atrasado** | Passou da data de vencimento | Pagar Agora (com multa) |
| **Pago** | Já foi paga | Ver data de pagamento |

---

## 💡 Exemplo de Uso

### Cenário: Aluno pagando propina de Janeiro atrasada

1. Aluno acessa "Minhas Propinas"
2. Vê "Propina Janeiro 2024" com status "Atrasado"
3. Clica "Pagar Agora"
4. **STEP 1**: Vê:
   - Mês: Janeiro 2024
   - Valor: 45.000 KZ
   - Multa: 6.750 KZ (15%)
   - **Total: 51.750 KZ**
5. Escolhe "Multicaixa Express"
6. **STEP 2**: Vê instruções
   - Abre Multicaixa no telemóvel
   - Entidade: 12345
   - Referência: ISPEKA000001
   - Valor: 51.750 KZ
7. Efetua pagamento no telemóvel
8. Volta ao navegador e insere referência: "TXID123456"
9. Clica "Confirmar Pagamento de 51.750 KZ"
10. **STEP 3**: Sucesso!
    - Sistema confirma pagamento
    - Propina marcada como paga
    - Email enviado com comprovante

---

## 🔍 Status do Pagamento

O status sempre mostra:
- **Confirmado** - Pagamento foi aceito
- **Pendente** - Aguardando confirmação (raramente usado)

---

## 📱 Interface Responsiva

- ✅ Funciona em desktop
- ✅ Funciona em tablet
- ✅ Funciona em mobile
- ✅ Cards organizados em grid adaptativo
- ✅ Botões grandes e fáceis de clicar

---

## 🚀 Como Testar

1. Login como aluno
2. Aceder a "Minhas Propinas"
3. Clicar "Pagar Agora" em qualquer propina não paga
4. Completar os 3 passos
5. Verificar em "Histórico" que o pagamento aparece
6. Verificar em "Minhas Propinas" que status mudou para "Pago"

---

## ⚙️ Configuração de Métodos de Pagamento

Os métodos estão configurados em `/pages/Pagamento.jsx`:

```javascript
const metodosPagamento = [
  { id: 'multicaixa', nome: 'Multicaixa Express', ... },
  { id: 'transferencia', nome: 'Transferência Bancária', ... },
  { id: 'deposito', nome: 'Depósito Bancário', ... },
  { id: 'express', nome: 'Pagamento Express', ... },
];
```

Para adicionar/alterar métodos, editar este array.

---

## 📞 Suporte

Para questões sobre pagamentos ou propinas, contacte a administração em `/admin/pagamentos`.


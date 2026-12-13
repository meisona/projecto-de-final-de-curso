# 🏗️ Arquitetura do Sistema de Pagamento

## 📐 Diagrama de Arquitetura

```
┌─────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React)                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  Propinas.jsx                    Pagamento.jsx                   │
│  ┌─────────────────┐            ┌─────────────────┐             │
│  │ Lista propinas  │            │ STEP 1: Resumo  │             │
│  │ com status      │            │ Método seleção  │             │
│  │ Filtros         │            │ STEP 2: Confirm │             │
│  │ Botão pagar     │───────────→│ Referência      │             │
│  └─────────────────┘            │ STEP 3: Sucesso │             │
│                                  └────────┬────────┘             │
│  Historico.jsx                           │                      │
│  ┌─────────────────┐                     │                      │
│  │ Ver pagamentos  │◄────────────────────┘                      │
│  │ realizados      │                                             │
│  │ Com filtros     │                                             │
│  └─────────────────┘                                             │
│                                                                   │
│  Layout.jsx (StudentRoute + AdminRoute)                         │
│  ┌─────────────────┐                                             │
│  │ Menu dinâmico   │                                             │
│  │ Aluno vs Admin  │                                             │
│  └─────────────────┘                                             │
│                                                                   │
└────────────────────────┬──────────────────────────────────────────┘
                         │ API HTTP/JSON
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                         BACKEND (Node.js/Express)                │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  Routes: pagamentos.js                                          │
│  ┌──────────────────────────────────────────────────────┐       │
│  │ GET  /minhas-propinas         → listaPropinas()     │       │
│  │ POST /pagar                   → registraPagamento() │       │
│  │ GET  /historico               → historicoAluno()    │       │
│  │ GET  /resumo                  → resumoFinanceiro()  │       │
│  └──────────────────────────────────────────────────────┘       │
│                                                                   │
│  Routes: admin.js                                               │
│  ┌──────────────────────────────────────────────────────┐       │
│  │ GET  /admin/dashboard         → resumoGeral()       │       │
│  │ GET  /admin/pagamentos        → todosOsPagamentos() │       │
│  │ GET  /admin/pagamentos/aluno/:id → pagAluno()       │       │
│  │ GET  /admin/pagamentos/stats  → estatisticas()      │       │
│  └──────────────────────────────────────────────────────┘       │
│                                                                   │
│  Middleware: auth.js, isAdmin, isAluno                          │
│                                                                   │
└────────────────────────┬──────────────────────────────────────────┘
                         │ SQL Queries
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                         DATABASE (MySQL)                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  Table: propinas                Table: pagamentos               │
│  ┌───────────────────┐          ┌───────────────────┐           │
│  │ id (PK)           │          │ id (PK)           │           │
│  │ aluno_id (FK)     │          │ propina_id (FK)   │           │
│  │ descricao         │          │ valor             │           │
│  │ mes               │          │ metodo_pagamento  │           │
│  │ ano_letivo        │          │ referencia        │           │
│  │ valor             │          │ data_pagamento    │           │
│  │ multa             │──◄───────│ status            │           │
│  │ valor_total       │          │ observacoes       │           │
│  │ data_vencimento   │          └───────────────────┘           │
│  │ data_pagamento    │                                          │
│  │ status            │          Table: usuarios                 │
│  │ tem_multa         │          ┌───────────────────┐           │
│  │ criado_em         │          │ id (PK)           │           │
│  └───────────────────┘          │ nome              │           │
│           ▲                      │ email             │           │
│           │ Relação             │ tipo (aluno/admin)│           │
│           │ com aluno_id        │ ativo             │           │
│           │                     └───────────────────┘           │
│  Table: alunos                                                  │
│  ┌───────────────────┐                                          │
│  │ id (PK)           │                                          │
│  │ usuario_id (FK)◄──┼──────────┐                               │
│  │ numero_matricula  │          │ Relação                       │
│  │ curso_id          │          │                               │
│  │ telefone          │          │                               │
│  │ endereco          │          │                               │
│  │ ano_ingresso      │          │                               │
│  │ ano_atual         │          │                               │
│  └───────────────────┘          │                               │
│                                  │                               │
│                                  │                               │
│  Table: cursos                   │                               │
│  ┌───────────────────┐           │                               │
│  │ id (PK)           │           │                               │
│  │ nome              │           │                               │
│  │ descricao         │           │                               │
│  │ valor_propina     │           │                               │
│  │ duracao_anos      │           │                               │
│  │ ativo             │           │                               │
│  └───────────────────┘           │                               │
│                                  │                               │
│           usuarios ──────────────┘                               │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔗 Fluxo de Dados

### 1️⃣ Carregar Propinas
```
Frontend                    Backend                  Database
   │                           │                         │
   ├─ GET /minhas-propinas ──→ │                         │
   │                           ├─ SELECT * FROM propinas │
   │                           │ WHERE aluno_id = ?      │
   │                           ├─ verificarMulta()      │
   │                           │ (loop em cada propina)  │
   │                           │◄─ Dados + Multas      │
   │◄─ 200 OK + Propinas ──────┤                         │
   │ (com multa se houver)      │                         │
   │                            │                         │
```

### 2️⃣ Registar Pagamento
```
Frontend                    Backend                  Database
   │                           │                         │
   ├─ POST /pagar ────────────→│                         │
   │  (propina_id,             │                         │
   │   metodo,                 ├─ SELECT * FROM         │
   │   referencia)             │  propinas WHERE id      │
   │                           │                         │
   │                           ├─ verificarMulta()      │
   │                           │ (aplica 15% se atrado) │
   │                           │                         │
   │                           ├─ INSERT INTO pagamentos│
   │                           │ (com valor + multa)    │
   │                           │◄─ OK + ID             │
   │                           │                         │
   │                           ├─ UPDATE propinas      │
   │                           │ SET status = 'pago'   │
   │                           │◄─ OK                  │
   │◄─ 200 OK ─────────────────┤                         │
   │ (sucesso + ID pagamento)   │                         │
   │                            │                         │
```

### 3️⃣ Verificação de Multa
```
Backend Logic (verificarMulta function)

Input: propina object
  │
  ├─ Hoje = new Date()
  ├─ Vencimento = propina.data_vencimento
  │
  ├─ Se Hoje > Vencimento E tem_multa = 0 E status ≠ 'pago'
  │  └─ multa = propina.valor * 0.15
  │  └─ valor_total = propina.valor + multa
  │  └─ UPDATE propinas SET multa = ?, valor_total = ?, 
  │                        status = 'atrasado', tem_multa = 1
  │
  └─ Return propina com multa aplicada
```

---

## 🛡️ Fluxo de Segurança

### Autenticação
```
Login → JWT Token → Stored localStorage
                      │
Cada Request         │
   │                 │
   ├─ Header: Authorization: Bearer {token}
   │
   ├─ middleware/auth.js
   │  └─ jwt.verify(token)
   │
   ├─ Se válido: req.user = decoded
   └─ Se inválido: 401 Unauthorized
```

### Autorização (Aluno)
```
Route: POST /pagamentos/pagar
   │
   ├─ auth middleware
   ├─ isAluno middleware
   │  └─ if (req.user.tipo !== 'aluno') 
   │     └─ 403 Forbidden
   │
   ├─ Verificar propina existe
   ├─ Verificar aluno_id match com JWT
   ├─ Verificar não foi paga antes
   │
   └─ Se tudo OK → Registar pagamento
```

### Autorização (Admin)
```
Route: GET /admin/pagamentos
   │
   ├─ auth middleware
   ├─ isAdmin middleware
   │  └─ if (req.user.tipo !== 'admin') 
   │     └─ 403 Forbidden
   │
   └─ Retornar todos os pagamentos
```

---

## 🎯 Estados e Transições

### Propina States
```
        ┌─────────────┐
        │  PENDENTE   │ (Antes do vencimento)
        └──────┬──────┘
               │
         ┌─────▼─────┐
         │ Data passa?│
         └─────┬─────┘
              Sim
         ┌─────▼────────┐
         │   ATRASADO   │ (Depois vencimento + 15% multa)
         └─────┬────────┘
               │
         ┌─────▼──────┐     ┌──────────┐
         │ Pagar agora│────→│   PAGO   │ (Final)
         └────────────┘     └──────────┘
```

### Pagamento States
```
         ┌───────────────┐
         │   PENDENTE    │ (Raro - entrada manual)
         └───────┬───────┘
                 │
                 │ Confirmação do aluno
                 ▼
         ┌───────────────┐
         │  CONFIRMADO   │ (Status final após pagamento)
         └───────────────┘
```

---

## 📊 Relacionamentos

```
usuarios (1) ──→ (M) alunos
   │
   └─ tipo: 'aluno' ou 'admin'


alunos (1) ──→ (M) propinas
   │
   └─ aluno_id
   

propinas (1) ──→ (M) pagamentos
   │
   └─ propina_id


cursos (1) ──→ (M) alunos
   │
   └─ curso_id
```

---

## 🔄 Ciclo de Vida de um Pagamento

```
1. CRIAÇÃO
   └─ Propina criada (status = pendente)
   
2. VENCIMENTO
   └─ Aluno acessa /pagamentos/minhas-propinas
   └─ Backend verifica data
   └─ Se atrasada: aplica multa (15%)

3. PAGAMENTO
   └─ Aluno clica "Pagar Agora"
   └─ Completa 3 steps
   └─ POST /pagamentos/pagar
   
4. REGISTRO
   └─ Backend valida
   └─ Insere em tabela pagamentos
   └─ Atualiza propina.status = 'pago'
   
5. CONFIRMAÇÃO
   └─ Frontend mostra STEP 3 success
   └─ Aluno vê confirmação com detalhes
   
6. HISTÓRICO
   └─ Pagamento aparece em /historico
   └─ Admin vê em /admin/pagamentos
   └─ Dados armazenados para auditoria
```

---

## 💾 Dados de Exemplo

### Pagamento Registado
```json
{
  "id": 1,
  "propina_id": 4,
  "valor": 51750,
  "metodo_pagamento": "multicaixa",
  "referencia": "TXN20240115001",
  "comprovante": null,
  "data_pagamento": "2024-01-15T14:30:45.000Z",
  "status": "confirmado",
  "observacoes": null
}
```

### Propina Após Pagamento
```json
{
  "id": 4,
  "aluno_id": 1,
  "descricao": "Propina Junho 2024",
  "mes": 6,
  "ano_letivo": 2024,
  "valor": 45000,
  "multa": 6750,
  "valor_total": 51750,
  "data_vencimento": "2024-06-10",
  "data_pagamento": "2024-01-15T14:30:45.000Z",
  "status": "pago",
  "tem_multa": 1,
  "criado_em": "2024-01-01T00:00:00.000Z"
}
```

---

## 🎨 Componentes Frontend

```
App.jsx
├── PrivateRoute (autentica)
├── AdminRoute (verifica admin)
├── StudentRoute (verifica aluno)
│
└── Layout.jsx
    ├── Sidebar (menu dinâmico)
    │   ├── StudentMenu (Aluno)
    │   │   ├── Dashboard
    │   │   ├── Minhas Propinas  ────→ Propinas.jsx
    │   │   ├── Histórico         ────→ Historico.jsx
    │   │   └── Perfil            ────→ Perfil.jsx
    │   │
    │   └── AdminMenu (Admin)
    │       ├── Dashboard         ────→ AdminDashboard.jsx
    │       └── Pagamentos        ────→ AdminPagamentos.jsx
    │
    └── Outlet
        └── Componente selecionado
            └── Pagamento.jsx (3 Steps)
```

---

## 📈 Performance

### Otimizações Implementadas
- ✅ Lazy loading de propinas
- ✅ Caching de dados no frontend
- ✅ Validação no frontend (evita request inútil)
- ✅ Paginação no histórico (opcional)
- ✅ índices em BD para buscas rápidas

### Queries Otimizadas
- ✅ SELECT com WHERE clause específico
- ✅ JOINs apenas quando necessário
- ✅ Usar prepared statements
- ✅ Evitar loops desnecessários

---

## 🚀 Deployment

### Dependências Backend
```json
{
  "express": "^4.18.0",
  "mysql2": "^3.0.0",
  "jsonwebtoken": "^9.0.0",
  "dotenv": "^16.0.0",
  "cors": "^2.8.5"
}
```

### Dependências Frontend
```json
{
  "react": "^18.0.0",
  "react-router-dom": "^6.0.0",
  "axios": "^1.0.0",
  "react-toastify": "^9.0.0",
  "react-icons": "^4.0.0",
  "tailwindcss": "^3.0.0"
}
```

---

## 🔍 Monitoramento

### Logs Importantes
```
[Backend]
- Erro ao registar pagamento
- Multa aplicada com sucesso
- Tentativa de acesso não autorizado

[Frontend]
- Erro ao carregar propinas
- Validação falhou
- Pagamento processado
```

### Alertas
```
⚠️ Propina atrasada sem multa aplicada
⚠️ Pagamento registado mas status não atualizado
⚠️ Acesso não autorizado detectado
✅ Pagamento confirmado
```

---

## 🎓 Conclusão da Arquitetura

O sistema é bem estruturado com:
- ✅ Separação clara entre frontend/backend
- ✅ Proteção em múltiplas camadas
- ✅ Fluxo de dados lógico
- ✅ Base de dados normalizada
- ✅ Escalável para futuras melhorias


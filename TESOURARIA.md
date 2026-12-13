# Módulo de Tesouraria e Carteira Digital

Cada estudante passa a ter uma **carteira digital** dentro do sistema. A carteira é carregada pelos métodos habituais (Multicaixa Express, transferência, depósito, Pagamento Express) e as propinas são pagas **só** com o saldo da carteira. Pode pagar uma propina ou várias de uma vez.

A **tesouraria** (novo perfil `tesoureiro`; o `admin` também tem acesso) acompanha os saldos, os carregamentos e os pagamentos.

> Modo actual: **carregamento instantâneo simulado**. O saldo entra assim que o estudante confirma, sem ligação a um banco real.

## Instalação

```bash
cd backend
npm run migrate:tesouraria
```

A migração:
- cria as tabelas `carteiras` e `movimentos_carteira`;
- cria uma carteira com saldo 0 para cada aluno que já existe;
- cria o utilizador **tesouraria@ISPEKA.ao / Tesouraria@2026**, se ainda não houver nenhum tesoureiro. Altere a palavra-passe ou defina `TESOUREIRO_EMAIL` e `TESOUREIRO_SENHA` no `.env` antes de correr a migração.

Pode correr a migração mais de uma vez sem problemas.

Para criar mais tesoureiros (ou promover um utilizador existente):

```bash
npm run criar-tesoureiro -- "Nome Completo" email@ISPEKA.ao "PalavraPasse"
```

Numa instalação nova, `database/schema.sql` já inclui as tabelas e o utilizador `tesouraria@ISPEKA.ao` (senha `password`).

Configuração opcional no `backend/.env`:

```
CARTEIRA_CARREGAMENTO_MIN=100
CARTEIRA_CARREGAMENTO_MAX=5000000
```

## Regras

- O saldo nunca fica negativo (validação no servidor + `CHECK` na base de dados).
- Cada carregamento ou pagamento corre numa transacção com a carteira bloqueada (`SELECT ... FOR UPDATE`). Dois pedidos simultâneos não gastam o mesmo saldo e a mesma propina não é paga duas vezes.
- Ao pagar várias propinas, ou são pagas todas ou nenhuma.
- A multa de 15% é recalculada no momento do pagamento (a mesma regra de `minhas-propinas`).
- Só se pagam propinas do próprio aluno, que estejam activas (`ativo = 1`) e ainda por pagar.
- Cada movimento guarda o saldo antes e depois. O painel da tesouraria faz uma **conferência** automática: o saldo de cada carteira tem de ser igual a créditos − débitos.
- Os valores são calculados em cêntimos (inteiros) para evitar erros de arredondamento.

## API

### Aluno (`/api/carteira`)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/carteira` | Saldo, limites e métodos de carregamento |
| GET | `/api/carteira/movimentos?page=&limit=` | Extracto |
| POST | `/api/carteira/carregar` | `{ valor, metodo }` |
| POST | `/api/carteira/pagar` | `{ propina_ids: [4, 5, 6] }` |

`POST /api/pagamentos/pagar` (`{ propina_id }`) continua a existir, mas agora também debita da carteira.

Se o saldo não chegar, a resposta é `400` com `{ codigo: "SALDO_INSUFICIENTE", saldo, total, em_falta }`.

### Tesouraria (`/api/tesouraria`, perfis `tesoureiro` e `admin`)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/tesouraria/resumo` | Saldo total, hoje, mês, por método, últimos 7 dias, conferência |
| GET | `/api/tesouraria/movimentos` | Filtros: `tipo`, `categoria`, `metodo`, `data_inicio`, `data_fim`, `q`, `page`, `limit` |
| GET | `/api/tesouraria/carteiras` | Filtros: `q`, `com_saldo=1`, `page`, `limit` |
| GET | `/api/tesouraria/carteiras/:alunoId` | Carteira, dívida e extracto de um aluno |

## Ecrãs

**Estudante**
- *Minha Carteira*: saldo, carregamento (com atalho "Cobrir dívida") e extracto.
- *Minhas Propinas → Lista Completa*: caixas de selecção e botão "Pagar todas em dívida".
- *Pagamento*: resumo, saldo antes e depois. Se faltar saldo, um botão carrega o que falta e volta ao pagamento.
- *Dashboard*: novo cartão com o saldo da carteira.

**Tesouraria**
- *Painel*: indicadores do dia e do mês, carregamentos por método, últimos 7 dias, conferência e últimos movimentos.
- *Movimentos*: todos os movimentos, com filtros e totais.
- *Carteiras*: lista de alunos com saldo. Ao clicar num aluno abre o extracto completo.

## Ficheiros

```
backend/migrations/001_tesouraria.js   (novo)
backend/scripts/criar-tesoureiro.js    (novo)
backend/services/carteira.js           (novo: regras de dinheiro)
backend/middleware/roles.js            (novo)
backend/routes/carteira.js             (novo)
backend/routes/tesouraria.js           (novo)
backend/routes/pagamentos.js           (alterado: /pagar usa a carteira; só alunos)
backend/server.js, backend/package.json, database/schema.sql (alterados)

frontend/src/utils/formato.js                  (novo)
frontend/src/components/TabelaMovimentos.jsx   (novo)
frontend/src/components/DetalheCarteira.jsx    (novo)
frontend/src/pages/Carteira.jsx                (novo)
frontend/src/pages/TesourariaPainel.jsx        (novo)
frontend/src/pages/TesourariaMovimentos.jsx    (novo)
frontend/src/pages/TesourariaCarteiras.jsx     (novo)
frontend/src/pages/Pagamento.jsx               (reescrito)
frontend/src/pages/Propinas.jsx, Dashboard.jsx, Historico.jsx (alterados)
frontend/src/App.jsx, frontend/src/components/Layout.jsx      (alterados)
```

## Recibos (PDF)

| Quem | Rota | Notas |
|---|---|---|
| Aluno | `GET /api/pagamentos/recibo?ids=12,13,14` | Só pagamentos confirmados do próprio aluno |
| Aluno | `GET /api/pagamentos/:id/recibo` | Recibo de um pagamento (compatibilidade) |
| Tesouraria / admin | `GET /api/tesouraria/recibo?ids=12,13,14` | Qualquer aluno; sai marcado como **2ª via** com o nome de quem emitiu |

- **Um pagamento:** recibo simples `REC-AAAA-000123`.
- **Vários pagamentos:** recibo agrupado `REC-AAAA-AG-XXXXXX`, com uma linha por propina e o número individual de cada uma. O número depende só dos pagamentos incluídos, por isso a mesma selecção dá sempre o mesmo número. Máximo de 50 pagamentos, todos do mesmo aluno. Recibos longos passam para várias páginas, com "Página X de Y".
- O recibo inclui o total e o valor por extenso. Gerado em `backend/services/recibo.js` (biblioteca `pdfkit`).

Onde descarregar:
- **Aluno:** no *Histórico* (botão por pagamento, ou caixas de selecção para um recibo único) e no ecrã de sucesso depois de pagar (por propina, ou "Recibo único" quando paga várias).
- **Tesouraria:** ícone de recibo nos movimentos (Painel, Movimentos, ficha do aluno) e secção *Pagamentos e recibos* na ficha do aluno, que inclui pagamentos anteriores à carteira, com selecção para recibo único.

## Próximos passos possíveis
- Ligar o carregamento a um gateway real (ex.: referência Multicaixa com confirmação por webhook) em vez do modo simulado.
- Estorno de pagamentos e ajustes manuais de saldo pela tesouraria (com motivo e registo de quem fez).
- Extracto da carteira em PDF.

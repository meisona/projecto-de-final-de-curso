# Testes automáticos

O backend tem **90 testes automáticos** (Jest + Supertest) que verificam as regras críticas do sistema: autenticação, carteira digital, pagamentos, recibos e permissões.

## Como executar

Na pasta `backend`:

```bash
npm install          # instala o Jest e o Supertest (só da primeira vez)
npm test             # corre todos os testes
npm run test:unit    # só os testes unitários (não precisam de base de dados)
npm run test:cobertura   # testes + relatório de cobertura (pasta coverage/)
```

Os testes usam uma **base de dados própria, `isuka_db_teste`**, criada automaticamente a partir de `database/schema.sql` com as credenciais do `backend/.env`. A base de dados verdadeira (`isuka_db`) nunca é tocada: por segurança, os testes recusam-se a correr se o nome da base de teste não terminar em `_teste`. Também não são enviados e-mails reais.

Para usar outro nome: `DB_NAME_TESTE=outra_base_teste` no `.env`.

## O que é testado

| Ficheiro | Testes | O que garante |
|---|---|---|
| `tests/unit/regras.test.js` | Multa, valor por extenso, senha, dados pessoais | Multa de 15% só depois do vencimento; cálculo em cêntimos sem erros de arredondamento; "51 750" → "Cinquenta e um mil setecentos e cinquenta kwanzas"; regras da senha e do período |
| `tests/integracao/auth.test.js` | Logins, bloqueio, recuperação, registo | Estudante entra só com o nº de estudante e a tesouraria só no acesso interno (sem revelar contas); bloqueio à 3.ª tentativa, mesmo com pedidos em simultâneo; link de recuperação só por hash, de uso único, com validade e limite de pedidos; admin desbloqueia |
| `tests/integracao/carteira.test.js` | Carregamentos, pagamentos, concorrência | Limites e validação dos valores; pagamento em lote "tudo ou nada"; multa aplicada; não paga propinas já pagas, desactivadas ou de outro aluno; **dois pagamentos em simultâneo: só um passa**; o saldo bate sempre com o extracto |
| `tests/integracao/recibos-e-permissoes.test.js` | Recibos, perfis, perfil, tesouraria | PDF válido; recibo agrupado com número estável; um aluno não vê recibos de outro; 2.ª via da tesouraria; cada perfil só acede ao que lhe pertence (401/403); campos académicos não editáveis; conferência da tesouraria sem divergências |

## Os testes apanham erros reais

Para confirmar que os testes não passam "por acaso", foram introduzidas falhas de propósito no código:

| Falha introduzida | Resultado |
|---|---|
| Retirar o bloqueio `SELECT … FOR UPDATE` da carteira | ❌ 2 testes de concorrência falharam (saldo errado e propina paga duas vezes) |
| Mudar a multa de 15% para 10% | ❌ 3 testes falharam |
| Deixar a tesouraria entrar pelo portal do estudante | ❌ 2 testes falharam |

Com o código correcto, os 90 testes passam.

## Cobertura (partes críticas)

| Módulo | Linhas cobertas |
|---|---|
| `services/carteira.js` (regras de dinheiro) | ~96% |
| `services/recibo.js` | ~97% |
| `routes/carteira.js` | ~92% |
| `routes/auth.js` | ~87% |
| `middleware/auth.js`, `middleware/roles.js` | 100% |

As rotas antigas da administração (`routes/admin.js`, `admin-propinas.js`) têm menos cobertura, porque não fazem parte do núcleo financeiro.

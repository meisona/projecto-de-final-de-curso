# ISPEKA - Sistema de Gestão Escolar

Sistema de pagamento de propinas online para o **Instituto Superior Politécnico Kalandula de Angola**.

## Tecnologias Utilizadas

- **Frontend**: React + Tailwind CSS + Vite
- **Backend**: Node.js + Express
- **Banco de Dados**: MySQL

## Estrutura do Projeto

```
├── backend/          # API Node.js/Express
├── frontend/         # Aplicação React
└── database/         # Scripts SQL
```

## Instalação e Configuração

### 1. Banco de Dados MySQL

1. Certifique-se de que o MySQL está instalado e rodando
2. Execute o script SQL para criar o banco de dados:

```bash
mysql -u root -p < database/schema.sql
```

### 2. Backend

```bash
cd backend
npm install
npm run dev
```

O servidor estará disponível em: `http://localhost:5000`

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

A aplicação estará disponível em: `http://localhost:3000`

## Credenciais de Teste

**Aluno:**
- Email: `joao.silva@aluno.ISPEKA.ao`
- Senha: `password`

**Admin:**
- Email: `admin@ISPEKA.ao`
- Senha: `password`

## Funcionalidades

### Para Alunos:
- ✅ Login e registro
- ✅ Dashboard com resumo financeiro
- ✅ Visualização de propinas pendentes e pagas
- ✅ Pagamento online de propinas
- ✅ Histórico de pagamentos
- ✅ Perfil do estudante

### Métodos de Pagamento:
- Multicaixa Express
- Transferência Bancária
- Depósito Bancário
- Pagamento Express

## API Endpoints

### Autenticação
- `POST /api/auth/login` - Login
- `POST /api/auth/registro` - Registro de novo aluno

### Alunos
- `GET /api/alunos/perfil` - Perfil do aluno logado
- `GET /api/alunos` - Listar todos os alunos (admin)

### Pagamentos
- `GET /api/pagamentos/minhas-propinas` - Propinas do aluno
- `GET /api/pagamentos/resumo` - Resumo financeiro
- `GET /api/pagamentos/historico` - Histórico de pagamentos
- `POST /api/pagamentos/pagar` - Efetuar pagamento

### Cursos
- `GET /api/cursos` - Listar cursos disponíveis

## Licença

© 2024 Instituto Superior Politécnico Kalandula de Angola


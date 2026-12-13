-- Criação do banco de dados ISPEKA
-- Instituto Superior Politécnico Kalandula de Angola

CREATE DATABASE IF NOT EXISTS isuka_db;
USE isuka_db;

-- Tabela de usuários
CREATE TABLE usuarios (
    id INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    senha VARCHAR(255) NOT NULL,
    tipo VARCHAR(20) DEFAULT 'aluno',
    ativo TINYINT(1) DEFAULT 1,
    tentativas_falhadas INT NOT NULL DEFAULT 0,  -- senhas erradas seguidas
    bloqueado_em DATETIME NULL,                  -- bloqueada após 3 tentativas
    ativada_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP, -- NULL = conta criada pelo admin, por activar
    criado_em DATETIME DEFAULT NULL,
    atualizado_em DATETIME DEFAULT NULL
);

-- Tabela de cursos
CREATE TABLE cursos (
    id INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100) NOT NULL,
    descricao TEXT,
    duracao_anos INT DEFAULT 4,
    valor_propina DECIMAL(10,2) NOT NULL,
    ativo TINYINT(1) DEFAULT 1,
    UNIQUE KEY uq_cursos_nome (nome)
);

-- Tabela de alunos
CREATE TABLE alunos (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    numero_matricula VARCHAR(20) UNIQUE NOT NULL,
    bi VARCHAR(20),
    telefone VARCHAR(20),
    endereco TEXT,
    curso_id INT,
    periodo ENUM('manha', 'tarde', 'noite') NULL,   -- período de estudo
    ano_ingresso INT DEFAULT 2024,
    ano_atual INT DEFAULT 1,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (curso_id) REFERENCES cursos(id)
);

-- Tabela de propinas
CREATE TABLE propinas (
    id INT PRIMARY KEY AUTO_INCREMENT,
    aluno_id INT NOT NULL,
    descricao VARCHAR(100) NOT NULL,
    mes INT NOT NULL,
    ano_letivo INT NOT NULL,
    valor DECIMAL(10,2) NOT NULL,
    multa DECIMAL(10,2) DEFAULT 0,
    valor_total DECIMAL(10,2) NOT NULL,
    data_vencimento DATE NOT NULL,
    data_pagamento DATETIME,
    status VARCHAR(20) DEFAULT 'pendente',
    tem_multa TINYINT(1) DEFAULT 0,
    ativo TINYINT(1) DEFAULT 1,
    criado_em DATETIME DEFAULT NULL,
    FOREIGN KEY (aluno_id) REFERENCES alunos(id) ON DELETE CASCADE
);

-- Tabela de pagamentos
CREATE TABLE pagamentos (
    id INT PRIMARY KEY AUTO_INCREMENT,
    propina_id INT NOT NULL,
    valor DECIMAL(10,2) NOT NULL,
    metodo_pagamento VARCHAR(50) NOT NULL,
    referencia VARCHAR(100),
    comprovante VARCHAR(255),
    data_pagamento DATETIME DEFAULT NULL,
    status VARCHAR(20) DEFAULT 'pendente',
    observacoes TEXT,
    FOREIGN KEY (propina_id) REFERENCES propinas(id)
);

-- =====================================================================
-- Módulo de Tesouraria: Carteira Digital do estudante
-- =====================================================================

-- Uma carteira por aluno; o saldo nunca pode ficar negativo
CREATE TABLE carteiras (
    id INT PRIMARY KEY AUTO_INCREMENT,
    aluno_id INT NOT NULL,
    saldo DECIMAL(12,2) NOT NULL DEFAULT 0,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_carteiras_aluno (aluno_id),
    CONSTRAINT fk_carteiras_aluno FOREIGN KEY (aluno_id) REFERENCES alunos(id),
    CONSTRAINT chk_carteiras_saldo CHECK (saldo >= 0)
) ENGINE=InnoDB;

-- Extracto: cada crédito (carregamento) e débito (pagamento de propina)
CREATE TABLE movimentos_carteira (
    id INT PRIMARY KEY AUTO_INCREMENT,
    carteira_id INT NOT NULL,
    tipo ENUM('credito', 'debito') NOT NULL,
    categoria VARCHAR(30) NOT NULL,          -- carregamento | pagamento_propina
    valor DECIMAL(12,2) NOT NULL,
    saldo_anterior DECIMAL(12,2) NOT NULL,
    saldo_posterior DECIMAL(12,2) NOT NULL,
    metodo VARCHAR(30) NULL,                 -- multicaixa, transferencia, ... ou carteira
    telefone VARCHAR(15) NULL,               -- telemóvel do Multicaixa Express (carregamentos)
    referencia VARCHAR(40) NOT NULL,         -- CAR-AAAAMMDD-XXXXXXXX / PAG-...
    lote VARCHAR(40) NULL,                   -- agrupa várias propinas pagas de uma vez
    descricao VARCHAR(255) NULL,
    propina_id INT NULL,
    pagamento_id INT NULL,
    usuario_id INT NULL,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_movimentos_referencia (referencia),
    KEY idx_movimentos_carteira_data (carteira_id, criado_em),
    KEY idx_movimentos_data (criado_em),
    KEY idx_movimentos_categoria (categoria),
    KEY idx_movimentos_lote (lote),
    CONSTRAINT fk_movimentos_carteira FOREIGN KEY (carteira_id) REFERENCES carteiras(id),
    CONSTRAINT fk_movimentos_propina FOREIGN KEY (propina_id) REFERENCES propinas(id),
    CONSTRAINT fk_movimentos_pagamento FOREIGN KEY (pagamento_id) REFERENCES pagamentos(id),
    CONSTRAINT chk_movimentos_valor CHECK (valor > 0)
) ENGINE=InnoDB;

-- Pedidos de redefinição de senha (só o hash do token é guardado)
CREATE TABLE redefinicoes_senha (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    tipo VARCHAR(12) NOT NULL DEFAULT 'redefinicao',  -- 'redefinicao' ou 'activacao'
    token_hash CHAR(64) NOT NULL,
    expira_em DATETIME NOT NULL,
    usado_em DATETIME NULL,
    ip VARCHAR(45) NULL,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_redefinicoes_token (token_hash),
    KEY idx_redefinicoes_usuario (usuario_id, criado_em),
    CONSTRAINT fk_redefinicoes_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Notificações da tesouraria (um estudante pagou propinas)
CREATE TABLE notificacoes (
    id INT PRIMARY KEY AUTO_INCREMENT,
    tipo VARCHAR(30) NOT NULL,                -- pagamento_propina
    titulo VARCHAR(120) NOT NULL,
    mensagem VARCHAR(255) NOT NULL,
    valor DECIMAL(12,2) NULL,
    lote VARCHAR(40) NULL,                    -- liga aos movimentos do pagamento
    aluno_id INT NULL,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    KEY idx_notificacoes_data (criado_em),
    CONSTRAINT fk_notificacoes_aluno FOREIGN KEY (aluno_id) REFERENCES alunos(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- O que cada utilizador da tesouraria já leu
CREATE TABLE notificacoes_lidas (
    notificacao_id INT NOT NULL,
    usuario_id INT NOT NULL,
    lida_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (notificacao_id, usuario_id),
    CONSTRAINT fk_lidas_notificacao FOREIGN KEY (notificacao_id) REFERENCES notificacoes(id) ON DELETE CASCADE,
    CONSTRAINT fk_lidas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Inserir cursos de exemplo (IGNORE: se o script correr outra vez, não duplica)
INSERT IGNORE INTO cursos (nome, descricao, duracao_anos, valor_propina) VALUES
('Engenharia Informatica', 'Curso de Engenharia Informatica e Computacao', 5, 45000.00),
('Direito', 'Curso de Ciencias Juridicas', 5, 40000.00),
('Gestao de Empresas', 'Curso de Administracao e Gestao Empresarial', 4, 38000.00),
('Contabilidade e Auditoria', 'Curso de Ciencias Contabeis', 4, 38000.00),
('Psicologia', 'Curso de Psicologia Clinica', 5, 42000.00),
('Enfermagem', 'Curso de Ciencias de Enfermagem', 4, 50000.00);

-- Inserir usuario admin padrao (senha: Erro ao carregar dados do perfil.)
INSERT INTO usuarios (nome, email, senha, tipo) VALUES
('Administrador', 'admin@ISPEKA.ao', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin');

-- Inserir aluno de teste (senha: password)
INSERT INTO usuarios (nome, email, senha, tipo) VALUES
('Joao Silva', 'joao.silva@aluno.ISPEKA.ao', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'aluno');

INSERT INTO alunos (usuario_id, numero_matricula, bi, telefone, curso_id, periodo, ano_atual) VALUES
(2, '245479', '001234567LA045', '923456789', 1, 'manha', 2);

-- Carteira do aluno de teste (saldo inicial 0)
INSERT INTO carteiras (aluno_id, saldo) VALUES (1, 0);

-- Utilizador da tesouraria (senha: password)
INSERT INTO usuarios (nome, email, senha, tipo) VALUES
('Tesouraria', 'tesouraria@ISPEKA.ao', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'tesoureiro');

-- Inserir propinas de exemplo para o aluno de teste
-- Propinas pagas (sem multa)
INSERT INTO propinas (aluno_id, descricao, mes, ano_letivo, valor, multa, valor_total, data_vencimento, status, tem_multa) VALUES
(1, 'Propina Janeiro 2024', 1, 2024, 45000.00, 0, 45000.00, '2024-01-10', 'pago', 0),
(1, 'Propina Fevereiro 2024', 2, 2024, 45000.00, 0, 45000.00, '2024-02-10', 'pago', 0),
(1, 'Propina Marco 2024', 3, 2024, 45000.00, 0, 45000.00, '2024-03-10', 'pago', 0),
-- Propinas pendentes (sem multa ainda - dentro do prazo)
(1, 'Propina Abril 2024', 4, 2024, 45000.00, 0, 45000.00, '2024-04-10', 'pendente', 0),
(1, 'Propina Maio 2024', 5, 2024, 45000.00, 0, 45000.00, '2024-05-10', 'pendente', 0),
-- Propina atrasada (com multa de 15%)
(1, 'Propina Junho 2024', 6, 2024, 45000.00, 6750.00, 51750.00, '2024-06-10', 'atrasado', 1);

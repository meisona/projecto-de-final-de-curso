const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/database');
const auth = require('../middleware/auth');
const { validarSenha } = require('../services/validacao');
const {
  enviarEmailRedefinicao,
  enviarEmailActivacao,
  enviarEmailActivacaoFuncionario,
  emailConfigurado
} = require('../services/email');
const links = require('../services/links');

const router = express.Router();

// ---------------------------------------------------------------------------
// Segurança do login
// ---------------------------------------------------------------------------
const MAX_TENTATIVAS = 3;
const VALIDADE_LINK_MIN = 30;
const MAX_PEDIDOS_RECUPERACAO = 3; // por conta, em cada 15 minutos

/**
 * Procura o utilizador pelo e-mail OU pelo número de estudante (matrícula).
 * Com "@" é tratado como e-mail (tesouraria e admin); sem "@" como número de estudante.
 * Na recuperação de senha são aceites os dois.
 */
const procurarUtilizador = async (identificador, colunas = 'u.*') => {
  const valor = String(identificador || '').trim();
  if (!valor) return null;
  const [rows] = valor.includes('@')
    ? await pool.query(`SELECT ${colunas} FROM usuarios u WHERE u.email = ?`, [valor])
    : await pool.query(
        `SELECT ${colunas} FROM usuarios u JOIN alunos a ON a.usuario_id = u.id WHERE a.numero_matricula = ?`,
        [valor.replace(/\s+/g, '').toUpperCase()]
      );
  return rows[0] || null;
};

const { hashToken } = links;

const mensagemBloqueio =
  'A sua conta foi bloqueada após 3 tentativas falhadas. Use "Recuperar senha" para definir uma nova senha.';

/**
 * Login com 3 tentativas; à 3.ª senha errada a conta fica bloqueada até redefinir a senha.
 *
 * Dois pontos de entrada separados:
 *  - POST /auth/login          estudantes: número de estudante + senha
 *  - POST /auth/login-interno  tesouraria e admin: e-mail + senha
 * Cada um responde "Credenciais inválidas" às contas do outro tipo, sem revelar que existem.
 */
const autenticar = async (req, res, { interno }) => {
  try {
    const identificador = String(req.body.identificador ?? req.body.email ?? '').trim();
    const { senha } = req.body;
    if (!identificador || !senha) {
      return res.status(400).json({
        message: interno ? 'Indique o e-mail e a senha' : 'Indique o número de estudante e a senha'
      });
    }

    const credenciaisInvalidas = () => res.status(401).json({ message: 'Credenciais inválidas' });

    // Estudantes: só número de estudante; interno: só e-mail
    const ehEmail = identificador.includes('@');
    if (interno !== ehEmail) return credenciaisInvalidas();

    const user = await procurarUtilizador(identificador);
    if (!user) return credenciaisInvalidas();
    if (interno && user.tipo === 'aluno') return credenciaisInvalidas();
    if (!interno && user.tipo !== 'aluno') return credenciaisInvalidas();

    // Conta desactivada pelo administrador (ex.: funcionário que saiu da tesouraria)
    if (Number(user.ativo) === 0) {
      return res.status(403).json({
        codigo: 'CONTA_DESACTIVADA',
        message: 'O acesso desta conta foi desactivado. Contacte o administrador.'
      });
    }

    // Conta criada pelo admin e ainda não activada: ainda não tem senha (não conta como tentativa)
    if (!user.ativada_em) {
      return res.status(403).json({
        codigo: 'CONTA_POR_ACTIVAR',
        message:
          'A sua conta ainda não foi activada. Abra o link de activação que recebeu por e-mail ' +
          'ou use "Esqueceu a senha?" para receber um novo.'
      });
    }

    // Conta bloqueada: nem a senha certa entra até ser redefinida
    if (user.bloqueado_em) {
      return res.status(423).json({ codigo: 'CONTA_BLOQUEADA', message: mensagemBloqueio });
    }

    const senhaValida = await bcrypt.compare(senha, user.senha);

    if (!senhaValida) {
      // Incremento atómico (pedidos em simultâneo não "perdem" tentativas).
      // No MySQL, a 2.ª atribuição já vê o valor incrementado.
      await pool.query(
        `UPDATE usuarios
         SET tentativas_falhadas = tentativas_falhadas + 1,
             bloqueado_em = IF(tentativas_falhadas >= ?, NOW(), bloqueado_em)
         WHERE id = ?`,
        [MAX_TENTATIVAS, user.id]
      );
      const [[estado]] = await pool.query(
        'SELECT tentativas_falhadas, bloqueado_em FROM usuarios WHERE id = ?',
        [user.id]
      );

      if (estado.bloqueado_em) {
        return res.status(423).json({ codigo: 'CONTA_BLOQUEADA', message: mensagemBloqueio });
      }

      const restantes = Math.max(MAX_TENTATIVAS - estado.tentativas_falhadas, 0);
      return res.status(401).json({
        codigo: 'SENHA_INCORRECTA',
        message: `Senha incorrecta. ${restantes === 1 ? 'Resta 1 tentativa' : `Restam ${restantes} tentativas`} antes de a conta ser bloqueada.`,
        tentativas_restantes: restantes
      });
    }

    if (user.tentativas_falhadas > 0) {
      await pool.query('UPDATE usuarios SET tentativas_falhadas = 0 WHERE id = ?', [user.id]);
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, tipo: user.tipo },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        nome: user.nome,
        email: user.email,
        tipo: user.tipo
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
};

router.post('/login', (req, res) => autenticar(req, res, { interno: false }));
router.post('/login-interno', (req, res) => autenticar(req, res, { interno: true }));

// Pedir link de redefinição de senha.
// A resposta é sempre a mesma, exista ou não a conta (não revela que e-mails estão registados).
router.post('/recuperar-senha', async (req, res) => {
  const resposta = {
    message: 'Se a conta existir, enviámos um link para redefinir a senha para o e-mail registado. Verifique a sua caixa de correio.'
  };
  if (!emailConfigurado()) resposta.modo_desenvolvimento = true;

  try {
    const identificador = req.body.identificador ?? req.body.email;
    if (!String(identificador || '').trim()) {
      return res.status(400).json({ message: 'Indique o seu e-mail ou número de estudante' });
    }

    // O link vai sempre para o e-mail registado na conta
    const user = await procurarUtilizador(identificador, 'u.id, u.nome, u.email, u.tipo, u.ativo, u.ativada_em');
    // Contas desactivadas não recebem links (mesma resposta, para não revelar nada)
    if (!user || Number(user.ativo) === 0) {
      return res.json(resposta);
    }

    // Limite de pedidos por conta para evitar abuso
    const [[{ recentes }]] = await pool.query(
      'SELECT COUNT(*) AS recentes FROM redefinicoes_senha WHERE usuario_id = ? AND criado_em >= NOW() - INTERVAL 15 MINUTE',
      [user.id]
    );
    if (recentes >= MAX_PEDIDOS_RECUPERACAO) {
      return res.json(resposta);
    }

    if (!user.ativada_em && user.tipo !== 'aluno') {
      // Funcionário com a conta por activar: novo e-mail de activação da tesouraria
      const { link, minutos } = await links.criarLink(pool, { usuarioId: user.id, tipo: 'activacao', ip: req.ip });
      const base = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
      await enviarEmailActivacaoFuncionario({
        para: user.email,
        nome: user.nome,
        link,
        horas: minutos / 60,
        entrada: `${base}/acesso-interno`
      });
    } else if (!user.ativada_em) {
      // Conta ainda por activar: envia de novo o e-mail de activação
      const [[aluno]] = await pool.query('SELECT numero_matricula FROM alunos WHERE usuario_id = ?', [user.id]);
      const { link, minutos } = await links.criarLink(pool, { usuarioId: user.id, tipo: 'activacao', ip: req.ip });
      await enviarEmailActivacao({
        para: user.email,
        nome: user.nome,
        numero: aluno?.numero_matricula || '',
        link,
        horas: minutos / 60
      });
    } else {
      const { link, minutos } = await links.criarLink(pool, { usuarioId: user.id, tipo: 'redefinicao', ip: req.ip });
      await enviarEmailRedefinicao({ para: user.email, nome: user.nome, link, minutos });
    }
    res.json(resposta);
  } catch (error) {
    console.error('Erro ao enviar o e-mail de recuperação:', error.message);
    res.status(500).json({ message: 'Não foi possível enviar o e-mail agora. Tente novamente dentro de alguns minutos.' });
  }
});

// Procura um pedido de redefinição válido (existe, não usado, não expirado)
const obterPedidoValido = async (token) => {
  if (!token || typeof token !== 'string' || token.length > 100) return null;
  const [rows] = await pool.query(
    `SELECT r.id, r.usuario_id, r.tipo, u.email, u.nome, u.tipo AS perfil, a.numero_matricula
     FROM redefinicoes_senha r
     JOIN usuarios u ON u.id = r.usuario_id
     LEFT JOIN alunos a ON a.usuario_id = u.id
     WHERE r.token_hash = ? AND r.usado_em IS NULL AND r.expira_em > NOW()`,
    [hashToken(token)]
  );
  return rows[0] || null;
};

// O ecrã "Redefinir senha" confirma primeiro se o link ainda é válido
router.get('/redefinir-senha/:token', async (req, res) => {
  try {
    const pedido = await obterPedidoValido(req.params.token);
    if (!pedido) {
      return res.status(400).json({
        codigo: 'LINK_INVALIDO',
        message: 'Este link expirou ou já foi usado. Peça um novo link em "Esqueceu a senha?".'
      });
    }
    // E-mail parcialmente escondido: jo***@aluno.ispeka.ao
    const [utilizador, dominio] = pedido.email.split('@');
    const resposta = {
      valido: true,
      tipo: pedido.tipo,
      perfil: pedido.perfil === 'aluno' ? 'aluno' : 'interno',
      email: `${utilizador.slice(0, 2)}***@${dominio}`
    };
    if (pedido.tipo === 'activacao') {
      resposta.nome = String(pedido.nome || '').split(' ')[0];
      if (pedido.perfil === 'aluno') resposta.numero = pedido.numero_matricula;
    }
    res.json(resposta);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Definir a nova senha: desbloqueia a conta e invalida o link
router.post('/redefinir-senha', async (req, res) => {
  const { token, nova_senha } = req.body;
  const erroSenha = validarSenha(nova_senha);
  if (erroSenha) {
    return res.status(400).json({ message: erroSenha, erros: { nova_senha: erroSenha } });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT r.id, r.usuario_id, r.tipo, u.tipo AS perfil
       FROM redefinicoes_senha r JOIN usuarios u ON u.id = r.usuario_id
       WHERE r.token_hash = ? AND r.usado_em IS NULL AND r.expira_em > NOW()
       FOR UPDATE`,
      [hashToken(String(token || ''))]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(400).json({
        codigo: 'LINK_INVALIDO',
        message: 'Este link expirou ou já foi usado. Peça um novo link em "Esqueceu a senha?".'
      });
    }
    const pedido = rows[0];

    const hash = await bcrypt.hash(nova_senha, 10);
    await conn.query(
      `UPDATE usuarios
       SET senha = ?, tentativas_falhadas = 0, bloqueado_em = NULL, atualizado_em = NOW(),
           ativada_em = COALESCE(ativada_em, NOW())
       WHERE id = ?`,
      [hash, pedido.usuario_id]
    );
    await conn.query(
      'UPDATE redefinicoes_senha SET usado_em = NOW() WHERE usuario_id = ? AND usado_em IS NULL',
      [pedido.usuario_id]
    );
    const [[aluno]] = await conn.query('SELECT numero_matricula FROM alunos WHERE usuario_id = ?', [pedido.usuario_id]);
    await conn.commit();

    res.json({
      tipo: pedido.tipo,
      perfil: pedido.perfil === 'aluno' ? 'aluno' : 'interno',
      numero: aluno?.numero_matricula || null,
      message:
        pedido.tipo === 'activacao'
          ? pedido.perfil === 'aluno'
            ? 'Conta activada! Já pode entrar com o seu número de estudante e a senha que escolheu.'
            : 'Conta activada! Já pode entrar com o seu e-mail e a senha que escolheu.'
          : 'Senha redefinida com sucesso. Já pode entrar com a nova senha.'
    });
  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  } finally {
    conn.release();
  }
});

// O registo público de estudantes foi removido: as contas são criadas pelo administrador
// (POST /api/admin/estudantes) e activadas pelo estudante através do link enviado por e-mail.

// Alterar a própria senha (qualquer perfil autenticado)
router.put('/senha', auth, async (req, res) => {
  try {
    const { senha_atual, nova_senha } = req.body;

    if (!senha_atual) {
      return res.status(400).json({ message: 'Indique a senha actual', erros: { senha_atual: 'Obrigatória' } });
    }
    const erroSenha = validarSenha(nova_senha);
    if (erroSenha) {
      return res.status(400).json({ message: erroSenha, erros: { nova_senha: erroSenha } });
    }
    if (senha_atual === nova_senha) {
      return res.status(400).json({
        message: 'A nova senha tem de ser diferente da actual',
        erros: { nova_senha: 'Igual à senha actual' }
      });
    }

    const [users] = await pool.query('SELECT id, senha FROM usuarios WHERE id = ?', [req.user.id]);
    if (users.length === 0) {
      return res.status(404).json({ message: 'Utilizador não encontrado' });
    }

    const certa = await bcrypt.compare(senha_atual, users[0].senha);
    if (!certa) {
      return res.status(400).json({ message: 'A senha actual está incorrecta', erros: { senha_atual: 'Incorrecta' } });
    }

    const hash = await bcrypt.hash(nova_senha, 10);
    await pool.query('UPDATE usuarios SET senha = ?, atualizado_em = NOW() WHERE id = ?', [hash, req.user.id]);

    res.json({ message: 'Senha alterada com sucesso' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

module.exports = router;


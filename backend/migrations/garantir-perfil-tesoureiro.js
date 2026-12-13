/**
 * Garante que a coluna usuarios.tipo aceita o valor 'tesoureiro'.
 *
 * Em algumas bases de dados a coluna foi criada como ENUM('aluno','admin')
 * em vez de VARCHAR. Nesse caso o valor 'tesoureiro' é acrescentado ao ENUM,
 * mantendo os valores existentes, o valor por defeito e o NULL/NOT NULL.
 */
const garantirPerfilTesoureiro = async (pool) => {
  const [colunas] = await pool.query(
    `SELECT COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios' AND COLUMN_NAME = 'tipo'`
  );

  if (colunas.length === 0) {
    throw new Error("A tabela usuarios não tem a coluna 'tipo'");
  }

  const col = colunas[0];
  const nulo = col.IS_NULLABLE === 'YES' ? 'NULL' : 'NOT NULL';
  // MariaDB devolve o default já entre aspas ('aluno'); MySQL devolve sem aspas
  const padraoBruto = col.COLUMN_DEFAULT;
  const padrao =
    padraoBruto === null || padraoBruto === 'NULL'
      ? ''
      : ` DEFAULT ${/^'.*'$/.test(padraoBruto) ? padraoBruto : `'${padraoBruto.replace(/'/g, "''")}'`}`;

  if (col.DATA_TYPE === 'enum') {
    if (/'tesoureiro'/.test(col.COLUMN_TYPE)) return 'ENUM já inclui tesoureiro';
    const novoTipo = col.COLUMN_TYPE.replace(/\)\s*$/, ",'tesoureiro')");
    await pool.query(`ALTER TABLE usuarios MODIFY COLUMN tipo ${novoTipo} ${nulo}${padrao}`);
    return `ENUM alterado para ${novoTipo}`;
  }

  if (['varchar', 'char'].includes(col.DATA_TYPE) && Number(col.CHARACTER_MAXIMUM_LENGTH) < 'tesoureiro'.length) {
    await pool.query(`ALTER TABLE usuarios MODIFY COLUMN tipo VARCHAR(20) ${nulo}${padrao}`);
    return 'coluna alargada para VARCHAR(20)';
  }

  return `coluna ${col.COLUMN_TYPE} já aceita tesoureiro`;
};

module.exports = { garantirPerfilTesoureiro };

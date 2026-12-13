/**
 * Ícones do sistema — Flaticon UIcons (estilo "Regular Rounded").
 * Pacote: @flaticon/flaticon-uicons · https://www.flaticon.com/uicons
 *
 * Todos os ícones são definidos aqui, com nomes em português. Para trocar um ícone
 * em todo o sistema basta mudar o nome Flaticon nesta lista.
 * A licença gratuita do Flaticon exige atribuição: ver o rodapé do Layout e do AuthShell.
 */
import '@flaticon/flaticon-uicons/css/regular/rounded.css';

function criarIcone(nome) {
  function Icone({ className = '', size, style, title, ...resto }) {
    return (
      <i
        className={`fi fi-rr-${nome} icone ${className}`}
        style={size ? { fontSize: typeof size === 'number' ? `${size}px` : size, ...style } : style}
        aria-hidden={title ? undefined : true}
        role={title ? 'img' : undefined}
        aria-label={title}
        title={title}
        {...resto}
      />
    );
  }
  Icone.displayName = `Icone(${nome})`;
  return Icone;
}

// Dinheiro e pagamentos
export const IconeCarteira = criarIcone('wallet');
export const IconeCartao = criarIcone('credit-card');
export const IconeBanco = criarIcone('bank');
export const IconeRecibo = criarIcone('receipt');
export const IconeEntrada = criarIcone('arrow-down-left');
export const IconeSaida = criarIcone('arrow-up-right');
export const IconeRapido = criarIcone('bolt');
export const IconeTelemovel = criarIcone('mobile-notch');
export const IconeCarregamento = criarIcone('money-bills');
export const IconePropina = criarIcone('graduation-cap');
export const IconeTransferencia = criarIcone('money-transfer-coin-arrow');
export const IconeReciboPdf = criarIcone('file-pdf');
export const IconeExcel = criarIcone('file-excel');
export const IconeRelatorio = criarIcone('file-chart-line');
export const IconeSetaBaixo = criarIcone('arrow-small-down');
export const IconeSetaCima = criarIcone('arrow-small-up');

// Estado e avisos
export const IconeSucesso = criarIcone('check-circle');
export const IconeVisto = criarIcone('check');
export const IconeAlerta = criarIcone('exclamation');
export const IconeAviso = criarIcone('triangle-warning');
export const IconeInfo = criarIcone('info');
export const IconeNotificacao = criarIcone('bell');
export const IconeRelogio = criarIcone('clock');
export const IconeCalendario = criarIcone('calendar');

// Pessoas, conta e segurança
export const IconeUtilizador = criarIcone('circle-user');
export const IconeUtilizadores = criarIcone('users');
export const IconeCurso = criarIcone('graduation-cap');
export const IconeEmail = criarIcone('envelope');
export const IconeTelefone = criarIcone('phone-call');
export const IconeLocal = criarIcone('marker');
export const IconeCadeado = criarIcone('lock');
export const IconeDesbloquear = criarIcone('unlock');
export const IconeSeguranca = criarIcone('shield-check');
export const IconeVer = criarIcone('eye');
export const IconeOcultar = criarIcone('eye-crossed');
export const IconeEntrar = criarIcone('sign-in-alt');
export const IconeSair = criarIcone('sign-out-alt');

// Períodos de aulas
export const IconeManha = criarIcone('sunrise');
export const IconeTarde = criarIcone('sun');
export const IconeNoite = criarIcone('moon-stars');

// Navegação e acções
export const IconeInicio = criarIcone('home');
export const IconeMenu = criarIcone('menu-burger');
export const IconeAplicacoes = criarIcone('apps');
export const IconeLista = criarIcone('list');
export const IconeGraficoCircular = criarIcone('chart-pie');
export const IconeGraficoBarras = criarIcone('chart-histogram');
export const IconePesquisar = criarIcone('search');
export const IconeFiltro = criarIcone('filter');
export const IconeActualizar = criarIcone('refresh');
export const IconeAdicionar = criarIcone('plus');
export const IconeEditar = criarIcone('pencil');
export const IconeEnviar = criarIcone('paper-plane');
export const IconeDescarregar = criarIcone('download');
export const IconeFechar = criarIcone('cross-small');
export const IconeLigado = criarIcone('toggle-on');
export const IconeDesligado = criarIcone('toggle-off');
export const IconeVoltar = criarIcone('arrow-left');
export const IconeAvancar = criarIcone('arrow-right');
export const IconeAnterior = criarIcone('angle-small-left');
export const IconeSeguinte = criarIcone('angle-small-right');

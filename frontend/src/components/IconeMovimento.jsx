import {
  IconeCarregamento, IconePropina, IconeEntrada, IconeSaida, IconeSetaBaixo, IconeSetaCima,
  IconeTelemovel, IconeTransferencia, IconeBanco, IconeRapido, IconeCarteira, IconeCartao
} from './Icones';
import { METODOS } from '../utils/formato';

// Cada tipo de operação tem o seu ícone e a sua cor
const OPERACOES = {
  carregamento: { Icone: IconeCarregamento, cor: 'bg-green-50 text-green-700 ring-green-200' },
  pagamento_propina: { Icone: IconePropina, cor: 'bg-accent-50 text-accent-600 ring-accent-200' }
};

export const ICONES_METODO = {
  multicaixa: IconeTelemovel,
  transferencia: IconeTransferencia,
  deposito: IconeBanco,
  express: IconeRapido,
  carteira: IconeCarteira
};

/**
 * Ícone de um movimento da carteira: o símbolo diz QUE operação foi
 * (carregamento ou propina) e a pequena seta no canto diz se o dinheiro
 * ENTROU (verde, para baixo) ou SAIU (vermelho, para cima) da carteira.
 */
export function IconeMovimento({ movimento, grande = false }) {
  const credito = movimento.tipo === 'credito';
  const operacao = OPERACOES[movimento.categoria] || {
    Icone: credito ? IconeEntrada : IconeSaida,
    cor: credito ? 'bg-green-50 text-green-700 ring-green-200' : 'bg-red-50 text-red-600 ring-red-200'
  };
  const { Icone, cor } = operacao;
  const Seta = credito ? IconeSetaBaixo : IconeSetaCima;

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 rounded-xl ring-1 ring-inset ${cor} ${
        grande ? 'w-11 h-11 text-xl' : 'w-9 h-9 text-lg'
      }`}
      title={credito ? 'Entrada na carteira' : 'Saída da carteira'}
    >
      <Icone />
      <span
        className={`absolute -bottom-1 -right-1 inline-flex items-center justify-center w-4 h-4 rounded-full ring-2 ring-white text-white text-[10px] ${
          credito ? 'bg-green-600' : 'bg-red-500'
        }`}
      >
        <Seta />
      </span>
    </span>
  );
}

/** Método de pagamento com o respectivo ícone (Multicaixa, transferência, …). */
export function MetodoComIcone({ metodo }) {
  if (!metodo) return <span className="text-gray-400">-</span>;
  const Icone = ICONES_METODO[metodo] || IconeCartao;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-gray-600">
      <Icone className="text-gray-400" />
      {METODOS[metodo] || metodo}
    </span>
  );
}

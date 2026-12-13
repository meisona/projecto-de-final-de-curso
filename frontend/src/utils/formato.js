// Funções de formatação partilhadas pelo módulo de tesouraria e carteira

export const formatCurrency = (value) =>
  Number(value || 0).toLocaleString('pt-AO', {
    style: 'currency',
    currency: 'AOA',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });

export const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString('pt-AO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '-';

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('pt-AO') : '-';

export const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export const METODOS = {
  multicaixa: 'Multicaixa Express',
  transferencia: 'Transferência Bancária',
  deposito: 'Depósito Bancário',
  express: 'Pagamento Express',
  carteira: 'Carteira Digital'
};

export const CATEGORIAS = {
  carregamento: 'Carregamento',
  pagamento_propina: 'Pagamento de propina'
};

export const PERIODOS = {
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite'
};

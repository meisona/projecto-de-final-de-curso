import { useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import { descarregarRecibo } from '../services/recibo';

/**
 * Hook para descarregar recibos com indicação de "a descarregar".
 *
 *   const { descarregar, aDescarregar } = useRecibo({ tesouraria: true });
 *   descarregar([1, 2, 3], 'lote');   // a chave identifica o botão que fica em loading
 *   aDescarregar === 'lote'
 */
export default function useRecibo({ tesouraria = false } = {}) {
  const [aDescarregar, setADescarregar] = useState(null);

  const descarregar = useCallback(
    async (ids, chave = Array.isArray(ids) ? ids.join(',') : ids) => {
      setADescarregar(chave);
      try {
        await descarregarRecibo(ids, { tesouraria });
      } catch (error) {
        toast.error(error.message);
      } finally {
        setADescarregar(null);
      }
    },
    [tesouraria]
  );

  return { descarregar, aDescarregar };
}

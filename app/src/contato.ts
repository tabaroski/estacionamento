/**
 * WhatsApp do estacionamento, o mesmo da placa da entrada: (41) 98888-1638.
 * Confirmar com o cliente antes de publicar.
 */
export const WHATSAPP = '5541988881638';

export const linkWhatsApp = (texto = 'Olá! Estou usando o app do AV Estacionamento e preciso de ajuda.'): string =>
  `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`;

// Renders transactional email HTML from templates. Only the recipient's name
// and the buddy's message are dynamic; the rest is hardcoded in the template.
import { render } from '../lib/templateEngine.js';

const DEFAULTS = {
  name: 'Հակոբ Հակոբյան',
  message: 'Հաց կեր, ջուր խմի, տաք հագնվի, քեզ լավ նայի ու շատ չչարաճճիանաս։ Ձմեռ պապիկը հեռվից ամեն ինչ տեսնում է։ 😂',
};

export function renderWishlistEmail({ name, message } = {}) {
  return render('wishlist-notification', {
    recipientName: name ?? DEFAULTS.name,
    message: message ?? DEFAULTS.message,
  });
}

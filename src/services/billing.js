import { api } from './http';

export const billingService = {
  emailPdf({ clientId, kind, number, file }) {
    const form = new FormData();
    form.set('clientId', clientId);
    form.set('kind', kind);
    form.set('number', number);
    form.set('pdf', file);
    return api.post('/billing/email', form);
  },
};

import React, { useEffect, useState } from 'react';
import { LogOut, RefreshCw, ShieldCheck, Wallet, Users, MessageSquare, Activity } from 'lucide-react';
import { adminService } from '../../../services/adminService';

const money = (value) => `${Number(value || 0).toLocaleString('fr-FR')} FCFA`;

export default function AdminDashboardPage() {
  const [data, setData] = useState({ tenants: [], stats: {}, activities: [] });
  const [tenantPayouts, setTenantPayouts] = useState([]);
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [credentials, setCredentials] = useState({ email: '', password: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [overview, pendingPayouts] = await Promise.all([
        adminService.getOverview(),
        adminService.getTenantPayouts(),
      ]);
      setData(overview);
      setTenantPayouts(pendingPayouts);
    } catch (requestError) {
      if (requestError.response?.data?.code === 'ADMIN_CREDENTIALS_CHANGE_REQUIRED') {
        setError('Sécurité requise : définis un nouvel identifiant et un mot de passe d’au moins 16 caractères ci-dessous.');
        return;
      }
      setError(requestError.response?.data?.error || 'Erreur de chargement.');
    }
  };
  useEffect(() => { load(); }, []);

  const submitPayout = async (event) => {
    event.preventDefault(); setError(''); setMessage('');
    try {
      const result = await adminService.createPayout({ amount: Number(amount), phone_number: phone, payment_method: 'mobile_money' });
      setMessage(`Retrait créé. Disponible restant : ${money(result.available)}`); setAmount(''); await load();
    } catch (requestError) { setError(requestError.response?.data?.error || 'Retrait impossible.'); }
  };

  const updateCredentials = async (event) => {
    event.preventDefault(); setError('');
    try { await adminService.updateCredentials(credentials); setMessage('Identifiants mis à jour.'); setCredentials({ email: '', password: '' }); setError(''); await load(); }
    catch (requestError) { setError(requestError.response?.data?.error || 'Modification impossible.'); }
  };

  const approveTenantPayout = async (payout) => {
    const method = payout.payment_method === 'CM_OM' ? 'Orange Money' : 'MTN Mobile Money';
    if (!window.confirm(`Envoyer ${money(payout.amount)} à ${payout.phone_number} via ${method} ? Cette action déclenche un transfert réel.`)) return;
    setError(''); setMessage('');
    try {
      await adminService.initializeTenantPayout(payout.id);
      setMessage('Retrait envoyé à SasPay et en attente de confirmation.');
      await load();
    } catch (requestError) { setError(requestError.response?.data?.error || 'Envoi du retrait impossible.'); }
  };

  const verifyTenantPayout = async (payout) => {
    setError(''); setMessage('');
    try {
      const result = await adminService.verifyTenantPayout(payout.id);
      setMessage(result.status === 'SUCCESS'
        ? 'Retrait confirmé par SasPay.'
        : result.status === 'FAILED'
          ? 'Retrait refusé par SasPay ; le solde du gérant a été recrédité.'
          : `Statut SasPay : ${result.status}.`);
      await load();
    } catch (requestError) { setError(requestError.response?.data?.error || 'Vérification du retrait impossible.'); }
  };

  const rejectTenantPayout = async (payout) => {
    if (!window.confirm(`Refuser la demande de ${money(payout.amount)} et recréditer le wallet du gérant ?`)) return;
    setError(''); setMessage('');
    try {
      await adminService.rejectTenantPayout(payout.id);
      setMessage('Demande refusée et wallet recrédité.');
      await load();
    } catch (requestError) { setError(requestError.response?.data?.error || 'Refus du retrait impossible.'); }
  };

  const stats = data.stats || {};
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-8 space-y-6">
      <header className="flex flex-wrap gap-3 items-center justify-between">
        <div><p className="text-amber-400 text-xs uppercase font-bold tracking-widest">Superadmin</p><h1 className="text-2xl font-bold">Centre de supervision</h1></div>
        <div className="flex gap-2"><button onClick={load} className="p-2 rounded-xl bg-slate-800"><RefreshCw className="w-4 h-4" /></button><button onClick={adminService.logout} className="p-2 rounded-xl bg-red-500/10 text-red-400"><LogOut className="w-4 h-4" /></button></div>
      </header>
      {message && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">{message}</div>}
      {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[[Users, 'Gérants', data.tenants.length], [MessageSquare, 'Ventes SMS', money(stats.smsRevenue)], [Wallet, 'Retraits admin', money(stats.adminWithdrawn)], [Activity, 'Taux retiré SMS', `${stats.withdrawalRate || 0}%`], [ShieldCheck, 'Ventes WiFi (volume)', money(stats.wifiRevenue)], [Wallet, 'Commissions WiFi (5 %)', money(stats.wifiCommissionRevenue)]].map(([Icon, label, value]) => <div key={label} className="bg-slate-900 border border-slate-800 rounded-2xl p-4"><Icon className="w-4 h-4 text-amber-400 mb-3" /><p className="text-xs text-slate-500">{label}</p><p className="text-lg font-bold">{value}</p></div>)}
      </section>
      <section className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={submitPayout} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3"><h2 className="font-bold">Retirer les revenus SMS</h2><p className="text-xs text-slate-500">Les achats de packs SMS sont séparés des wallets des gérants.</p><input type="number" min="1000" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Montant FCFA" className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700" required /><input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Numéro Mobile Money" className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700" required /><button className="w-full p-3 rounded-xl bg-amber-500 text-slate-950 font-bold">Créer le retrait</button></form>
        <form onSubmit={updateCredentials} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3"><h2 className="font-bold">Modifier les identifiants</h2><input type="text" value={credentials.email} onChange={(event) => setCredentials({ ...credentials, email: event.target.value })} placeholder="Nouvel email ou identifiant" className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700" required /><input type="password" minLength="16" value={credentials.password} onChange={(event) => setCredentials({ ...credentials, password: event.target.value })} placeholder="Nouveau mot de passe (16 caractères minimum)" className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700" required /><button className="w-full p-3 rounded-xl bg-slate-700 font-bold">Enregistrer</button></form>
      </section>
      <section className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4">
          <h2 className="font-bold">Demandes de retrait des gérants</h2>
          <p className="mt-1 text-xs text-slate-500">Vérifie le bénéficiaire avant d’approuver un transfert. Les retraits restent en attente jusqu’à confirmation de SasPay.</p>
        </div>
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="text-slate-500 uppercase"><tr>
            <th className="p-2">Gérant</th><th className="p-2">Montant</th><th className="p-2">Bénéficiaire</th>
            <th className="p-2">Réseau</th><th className="p-2">Statut</th><th className="p-2">Action</th>
          </tr></thead>
          <tbody>{tenantPayouts.map((payout) => <tr key={payout.id} className="border-t border-slate-800">
            <td className="p-2">{payout.tenant_name}</td>
            <td className="p-2 font-semibold text-white">{money(payout.amount)}</td>
            <td className="p-2">{payout.phone_number}</td>
            <td className="p-2">{payout.payment_method === 'CM_OM' ? 'Orange Money' : 'MTN Mobile Money'}</td>
            <td className="p-2">{payout.saspay_payout_id ? (payout.saspay_status || 'Envoyé, à vérifier') : payout.saspay_approved_at ? 'Envoi à reprendre' : 'À approuver'}</td>
            <td className="p-2">
              {payout.saspay_payout_id ? (
                <button onClick={() => verifyTenantPayout(payout)} className="rounded-lg bg-slate-700 px-3 py-2 font-semibold text-white hover:bg-slate-600">Vérifier</button>
              ) : (
                <div className="flex gap-2">
                  <button onClick={() => approveTenantPayout(payout)} className="rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500">{payout.saspay_approved_at ? 'Reprendre l’envoi' : 'Approuver + envoyer'}</button>
                  {!payout.saspay_approved_at && <button onClick={() => rejectTenantPayout(payout)} className="rounded-lg bg-red-500/10 px-3 py-2 font-semibold text-red-300 hover:bg-red-500/20">Refuser</button>}
                </div>
              )}
            </td>
          </tr>)}
          {!tenantPayouts.length && <tr><td colSpan="6" className="p-6 text-center text-slate-500">Aucune demande de retrait en attente.</td></tr>}</tbody>
        </table>
      </section>
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto"><h2 className="font-bold mb-4">Gérants et mouvements</h2><table className="w-full text-left text-xs"><thead className="text-slate-500 uppercase"><tr><th className="p-2">Gérant</th><th className="p-2">Revenus SMS</th><th className="p-2">Revenus WiFi</th><th className="p-2">Retraits</th><th className="p-2">Taux retiré</th><th className="p-2">Solde SMS</th></tr></thead><tbody>{data.tenants.map((tenant) => <tr key={tenant.id} className="border-t border-slate-800"><td className="p-2"><b>{tenant.name}</b><br /><span className="text-slate-500">{tenant.email}</span></td><td className="p-2 text-emerald-400">{money(tenant.sms_revenue)}</td><td className="p-2">{money(tenant.wifi_revenue)}</td><td className="p-2 text-amber-400">{money(tenant.tenant_withdrawn)}</td><td className="p-2">{tenant.withdrawal_rate}%</td><td className="p-2">{tenant.sms_balance}</td></tr>)}</tbody></table></section>
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5"><h2 className="font-bold mb-4">Registre des activités</h2><div className="space-y-2 max-h-80 overflow-auto">{data.activities.map((activity) => <div key={activity.id} className="flex justify-between gap-4 border-b border-slate-800 pb-2 text-xs"><span>{activity.action} <span className="text-slate-500">{activity.target_type || ''} #{activity.target_id || ''}</span></span><time className="text-slate-500 whitespace-nowrap">{new Date(activity.created_at).toLocaleString('fr-FR')}</time></div>)}</div></section>
    </main>
  );
}

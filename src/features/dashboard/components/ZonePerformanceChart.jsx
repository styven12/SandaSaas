import React from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const formatMoney = (value) => `${Number(value || 0).toLocaleString('fr-FR')} FCFA`;

export default function ZonePerformanceChart({ zones = [] }) {
  const hasSales = zones.some((zone) => zone.revenue > 0 || zone.ticketsSold > 0);

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="mb-5">
        <h2 className="text-sm font-semibold text-slate-100">Rentabilité et ventes par zone</h2>
        <p className="mt-1 text-xs text-slate-400">
          Revenus nets crédités et tickets vendus pour chaque zone WiFi.
        </p>
      </div>

      {!zones.length ? (
        <div className="flex h-64 items-center justify-center text-center text-sm text-slate-500">
          Aucune zone WiFi n’est encore créée.
        </div>
      ) : !hasSales ? (
        <div className="flex h-64 items-center justify-center text-center text-sm text-slate-500">
          Les ventes apparaîtront ici après la première vente de ticket.
        </div>
      ) : (
        <div className="h-72 w-full" role="img" aria-label="Graphique des revenus nets et tickets vendus par zone">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={zones} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
              <CartesianGrid stroke="#29312c" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="zoneName"
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={{ stroke: '#374151' }}
                tickLine={false}
                interval={0}
                angle={-15}
                textAnchor="end"
                height={52}
              />
              <YAxis
                yAxisId="revenue"
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) => Number(value).toLocaleString('fr-FR')}
                width={72}
              />
              <YAxis
                yAxisId="tickets"
                orientation="right"
                allowDecimals={false}
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={38}
              />
              <Tooltip
                contentStyle={{ background: '#111713', border: '1px solid #374151', borderRadius: 12 }}
                labelStyle={{ color: '#f3f4f6', marginBottom: 4 }}
                formatter={(value, name) => [
                  name === 'Revenu net' ? formatMoney(value) : `${Number(value).toLocaleString('fr-FR')} tickets`,
                  name,
                ]}
              />
              <Legend wrapperStyle={{ color: '#cbd5e1', fontSize: 12 }} />
              <Bar
                yAxisId="revenue"
                dataKey="revenue"
                name="Revenu net"
                fill="#4ade80"
                radius={[5, 5, 0, 0]}
                maxBarSize={48}
              />
              <Line
                yAxisId="tickets"
                type="monotone"
                dataKey="ticketsSold"
                name="Tickets vendus"
                stroke="#a3a3a3"
                strokeWidth={2}
                dot={{ fill: '#a3a3a3', r: 3 }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

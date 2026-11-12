"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type RevenueChartPoint = {
  date: string;
  mrrMinor: number;
  userCount: number;
};

export function RevenueCharts({
  points,
  currency,
}: {
  points: RevenueChartPoint[];
  currency: string;
}) {
  if (points.length === 0) {
    return <p className="text-sm text-ink-muted">No snapshots yet. Capture a daily snapshot from Overview.</p>;
  }

  return (
    <div className="grid gap-8">
      <div className="h-64 w-full">
        <p className="mb-2 text-sm font-medium">MRR ({currency})</p>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="mrrMinor" name="MRR (minor)" stroke="var(--seal)" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="h-64 w-full">
        <p className="mb-2 text-sm font-medium">Users</p>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="userCount" name="Users" stroke="var(--ink)" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

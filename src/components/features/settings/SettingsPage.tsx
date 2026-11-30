"use client";

import { CheckCircle2, ExternalLink, Package, PlugZap, Plus, Save, Sheet as SheetIcon, Store } from "lucide-react";
import { useState, type FormEvent } from "react";
import { DataGate } from "@/components/features/DataGate";
import type { AppData } from "@/components/providers/DataProvider";
import { useAppData } from "@/components/providers/DataProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Alert, Button, Card, CardTitle, PageHeader, SeriesDot } from "@/components/ui/primitives";
import { useSettingsMutations, type HealthResult } from "@/hooks/useSettingsMutations";
import { errorMessage } from "@/lib/client/api-client";
import { formatMoney } from "@/lib/format";
import type { CurrencyStyle } from "@/lib/types";
import { newProductSchema, productUpdateSchema, settingsUpdateSchema } from "@/lib/validation";

const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "UTC"];
const baseInput =
  "h-11 rounded-xl border border-cream-300 bg-white px-3 text-sm text-broth-900 focus:border-soup-400 focus:outline-none focus:ring-4 focus:ring-soup-100";
const inputCls = `${baseInput} w-full`;

function SettingsForms({ data }: { data: AppData }) {
  const { reload } = useAppData();
  const toast = useToast();
  const { saveSettings, saveProducts, addProduct, checkHealth, busy } = useSettingsMutations();

  const [general, setGeneral] = useState({
    businessName: data.settings.businessName,
    currencyStyle: data.settings.currencyStyle,
    timezone: data.settings.timezone,
  });
  const [prices, setPrices] = useState(() => data.products.map((p) => ({ id: p.id, name: p.name, price: String(p.price), active: p.active })));
  const [newProduct, setNewProduct] = useState({ name: "", price: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  async function onGeneral(e: FormEvent) {
    e.preventDefault();
    const parsed = settingsUpdateSchema.safeParse(general);
    if (!parsed.success) return setErrors({ general: parsed.error.issues[0]?.message ?? "Invalid" });
    setErrors({});
    try {
      await saveSettings(parsed.data);
      toast("success", "Settings saved");
      await reload();
    } catch (err) {
      toast("error", `Not saved: ${errorMessage(err)}`);
    }
  }

  async function onProducts(e: FormEvent) {
    e.preventDefault();
    const parsed = productUpdateSchema.safeParse({ products: prices.map((p) => ({ id: p.id, price: Number(p.price), active: p.active })) });
    if (!parsed.success || prices.some((p) => p.price.trim() === "")) {
      return setErrors({ products: parsed.success ? "Every product needs a price" : (parsed.error.issues[0]?.message ?? "Invalid prices") });
    }
    setErrors({});
    try {
      await saveProducts(parsed.data.products);
      toast("success", "Products updated. New prices apply to new sales only.");
      await reload();
    } catch (err) {
      toast("error", `Not saved: ${errorMessage(err)}`);
    }
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    const parsed = newProductSchema.safeParse({ name: newProduct.name, price: Number(newProduct.price) });
    if (!parsed.success || newProduct.price.trim() === "") {
      return setErrors({ add: parsed.success ? "Enter a price" : (parsed.error.issues[0]?.message ?? "Invalid product") });
    }
    setErrors({});
    try {
      const { product } = await addProduct(parsed.data.name, parsed.data.price);
      setPrices((list) => [...list, { id: product.id, name: product.name, price: String(product.price), active: true }]);
      setNewProduct({ name: "", price: "" });
      toast("success", `Added ${product.name}`);
      await reload();
    } catch (err) {
      toast("error", `Not added: ${errorMessage(err)}`);
    }
  }

  async function onHealth() {
    setHealthError(null);
    try {
      setHealth(await checkHealth());
    } catch (err) {
      setHealth(null);
      setHealthError(errorMessage(err));
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardTitle icon={Store}>Business</CardTitle>
        <form onSubmit={onGeneral} className="space-y-4">
          <div>
            <label htmlFor="biz" className="mb-1 block text-sm font-medium text-broth-800">
              Business name
            </label>
            <input id="biz" className={inputCls} value={general.businessName} maxLength={60} onChange={(e) => setGeneral({ ...general, businessName: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cur" className="mb-1 block text-sm font-medium text-broth-800">
                Currency display (INR)
              </label>
              <select id="cur" className={inputCls} value={general.currencyStyle} onChange={(e) => setGeneral({ ...general, currencyStyle: e.target.value as CurrencyStyle })}>
                <option value="symbol">{formatMoney(1475, "symbol")}</option>
                <option value="code">{formatMoney(1475, "code")}</option>
                <option value="rs">{formatMoney(1475, "rs")}</option>
              </select>
            </div>
            <div>
              <label htmlFor="tz" className="mb-1 block text-sm font-medium text-broth-800">
                Timezone
              </label>
              <select id="tz" className={inputCls} value={general.timezone} onChange={(e) => setGeneral({ ...general, timezone: e.target.value })}>
                {[...new Set([general.timezone, ...TIMEZONES])].map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {errors.general && <Alert>{errors.general}</Alert>}
          <Button type="submit" loading={busy === "settings"}>
            <Save className="size-4" aria-hidden /> Save settings
          </Button>
        </form>
      </Card>

      <Card>
        <CardTitle icon={SheetIcon}>Google Sheets</CardTitle>
        <p className="text-sm text-broth-700">All sales are stored in your Google Sheet. Check the connection or open the sheet here.</p>
        <div className="mt-4">
          <Button variant="secondary" onClick={() => void onHealth()} loading={busy === "health"}>
            <PlugZap className="size-4" aria-hidden /> Test Google Sheets connection
          </Button>
          {health && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-emerald-800">
              <CheckCircle2 className="size-4" aria-hidden />
              Connected ({health.backend === "google" ? "Google Sheets" : "local demo storage"}, {health.latencyMs} ms)
              {health.spreadsheetUrl && (
                <a href={health.spreadsheetUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-soup-700 hover:underline">
                  Open spreadsheet <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </div>
          )}
          {healthError && (
            <div className="mt-3">
              <Alert>{healthError}</Alert>
            </div>
          )}
        </div>
      </Card>

      <Card className="lg:col-span-2">
        <CardTitle icon={Package}>Products & Prices</CardTitle>
        <form onSubmit={onProducts}>
          <ul className="divide-y divide-cream-200">
            {prices.map((p, i) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="flex min-w-48 flex-1 items-center gap-2 font-medium text-broth-900">
                  <SeriesDot index={i} /> {p.name}
                </span>
                <div className="flex items-center gap-2">
                  <label htmlFor={`price-${p.id}`} className="whitespace-nowrap text-sm text-broth-700">
                    Price ₹
                  </label>
                  <input
                    id={`price-${p.id}`}
                    inputMode="decimal"
                    className={`${baseInput} w-28 text-right`}
                    value={p.price}
                    onChange={(e) => setPrices((list) => list.map((x) => (x.id === p.id ? { ...x, price: e.target.value.replace(/[^\d.]/g, "") } : x)))}
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-broth-800">
                  <input
                    type="checkbox"
                    className="size-5 accent-soup-500"
                    checked={p.active}
                    onChange={(e) => setPrices((list) => list.map((x) => (x.id === p.id ? { ...x, active: e.target.checked } : x)))}
                  />
                  Active
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-broth-700">Price changes apply to new sales only. Saved days keep the price they were recorded with. Product names can’t be renamed (they label the spreadsheet columns).</p>
          {errors.products && (
            <div className="mt-3">
              <Alert>{errors.products}</Alert>
            </div>
          )}
          <Button type="submit" className="mt-4" loading={busy === "products"}>
            <Save className="size-4" aria-hidden /> Save products
          </Button>
        </form>

        <form onSubmit={onAdd} className="mt-6 border-t border-cream-200 pt-5">
          <h3 className="mb-3 text-sm font-semibold text-broth-900">Add a new soup</h3>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-48 flex-1">
              <label htmlFor="new-name" className="mb-1 block text-sm text-broth-700">
                Product name
              </label>
              <input id="new-name" className={inputCls} value={newProduct.name} maxLength={60} placeholder="e.g. Sweet Corn Soup" onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })} />
            </div>
            <div>
              <label htmlFor="new-price" className="mb-1 block text-sm text-broth-700">
                Price ₹
              </label>
              <input
                id="new-price"
                inputMode="decimal"
                className={`${baseInput} w-28 text-right`}
                value={newProduct.price}
                onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value.replace(/[^\d.]/g, "") })}
              />
            </div>
            <Button type="submit" variant="secondary" loading={busy === "add"}>
              <Plus className="size-4" aria-hidden /> Add product
            </Button>
          </div>
          {errors.add && (
            <div className="mt-3">
              <Alert>{errors.add}</Alert>
            </div>
          )}
        </form>
      </Card>
    </div>
  );
}

export function SettingsPage() {
  return (
    <div>
      <PageHeader title="Settings" subtitle="Business details, prices and storage." />
      <DataGate>{(data) => <SettingsForms data={data} />}</DataGate>
    </div>
  );
}

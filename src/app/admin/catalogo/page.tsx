"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Edit2,
  Eye,
  EyeOff,
  FolderOpen,
  Home,
  Loader2,
  Package,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  CUSTOMER_RANKS,
  type CatalogLevel,
  type CustomerRank,
  type FieldType,
  type FieldValidation,
} from "@/lib/constants";
import { slugify } from "@/lib/utils";
import {
  describeApiOrderRequirements,
  getProviderLabel,
} from "@/lib/integrations/requirements";
import { Modal } from "@/components/ui/Modal";
import { ImageInput } from "@/components/ui/ImageInput";
import { FontPicker } from "@/components/ui/FontPicker";
import { ChipStyleModal, type ChipStyleConfig } from "@/components/admin/ChipStyleModal";

interface StockBatchSummary {
  id: string;
  name: string;
  service: string;
  available: number;
}

interface ApprovedApiProduct {
  id: string;
  provider: string;
  external_product_id: string;
  name: string;
  section: string;
  provider_price: number;
  provider_currency: string;
  meta: Record<string, unknown>;
}

interface CustomFieldDraft {
  label: string;
  field_key: string;
  field_type: FieldType;
  validation: FieldValidation;
  is_required: boolean;
  max_length: number;
  placeholder: string;
  use_player_validator: boolean;
}

interface AdminCatalogItem {
  id: string;
  parent_id: string | null;
  level: CatalogLevel;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  has_children: boolean;
  stock_batch_id: string | null;
  external_provider?: string | null;
  external_product_id?: string | null;
  external_meta?: Record<string, unknown>;
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
  prices: Record<CustomerRank, string>;
  cost_usd?: string;
  custom_fields: CustomFieldDraft[];
}

const LEVEL_LABELS: Record<CatalogLevel, string> = {
  category: "Categorías",
  subcategory: "Subcategorías",
  product: "Productos",
  subproduct: "Subproductos",
};

const LEVEL_SINGULAR: Record<CatalogLevel, string> = {
  category: "Categoría",
  subcategory: "Subcategoría",
  product: "Producto",
  subproduct: "Subproducto",
};

function childLevel(parentLevel?: CatalogLevel | null): CatalogLevel {
  if (!parentLevel) return "category";
  if (parentLevel === "category") return "subcategory";
  if (parentLevel === "subcategory") return "product";
  return "subproduct";
}

export default function AdminCatalogPage() {
  const [items, setItems] = useState<AdminCatalogItem[]>([]);
  const [batches, setBatches] = useState<StockBatchSummary[]>([]);
  const [approvedApiProducts, setApprovedApiProducts] = useState<ApprovedApiProduct[]>([]);
  const [currentParentId, setCurrentParentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalParentId, setModalParentId] = useState<string | null>(null);

  // Constructor rápido de ruta multinivel dentro del modal (Categoría -> Subcategoría -> Producto -> Subproducto)
  const [routeMode, setRouteMode] = useState<"simple" | "builder">("simple");
  const [catChoice, setCatChoice] = useState<string>("__new__");
  const [newCatName, setNewCatName] = useState("");
  const [catDelegatesSub, setCatDelegatesSub] = useState(false);
  const [subChoice, setSubChoice] = useState<string>("__new__");
  const [newSubName, setNewSubName] = useState("");
  const [prodDelegatesSubprod, setProdDelegatesSubprod] = useState(false);
  const [prodParentChoice, setProdParentChoice] = useState<string>("__new__");
  const [newProdParentName, setNewProdParentName] = useState("");

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [hasChildren, setHasChildren] = useState(false);
  const [linkedStock, setLinkedStock] = useState(false);
  const [stockBatchId, setStockBatchId] = useState("");
  const [externalProvider, setExternalProvider] = useState<string | null>(null);
  const [externalProductId, setExternalProductId] = useState<string | null>(null);
  const [externalMeta, setExternalMeta] = useState<Record<string, unknown>>({});
  const [isActive, setIsActive] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [minQuantity, setMinQuantity] = useState("1");
  const [maxQuantity, setMaxQuantity] = useState("1");
  const [customFontEnabled, setCustomFontEnabled] = useState(false);
  const [fontFamily, setFontFamily] = useState("");
  const [chipStyle, setChipStyle] = useState<ChipStyleConfig>({});
  const [chipModalOpen, setChipModalOpen] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(true);
  const [pushTrigger, setPushTrigger] = useState<"paid" | "completed" | "both">("completed");
  const [pushTitle, setPushTitle] = useState("¡Tu compra de {producto} está lista!");
  const [pushBody, setPushBody] = useState(
    "Pedido {pedido}: {producto} fue procesado con éxito en ALV SHOP."
  );
  const [costUsd, setCostUsd] = useState("0.00");
  const [prices, setPrices] = useState<Record<CustomerRank, string>>(() =>
    Object.fromEntries(CUSTOMER_RANKS.map((r) => [r.value, "1.00"])) as Record<
      CustomerRank,
      string
    >
  );
  const [customFields, setCustomFields] = useState<CustomFieldDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [approvedProviderFilter, setApprovedProviderFilter] = useState<
    "all" | "recargas_america" | "hexz" | "rels_store"
  >("all");
  const shortcutConsumedRef = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/catalog", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setItems(d.items || []);
      setBatches(d.batches || []);
      setApprovedApiProducts(d.approvedApiProducts || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Atajo rápido desde cualquier subpágina de API (?api=<provider>&product=<external_product_id>)
  useEffect(() => {
    if (shortcutConsumedRef.current || loading || approvedApiProducts.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const apiParam = params.get("api");
    const productParam = params.get("product");
    if (!productParam) return;
    const matched = approvedApiProducts.find(
      (ap) =>
        ap.external_product_id === productParam &&
        (!apiParam || ap.provider === apiParam)
    );
    if (matched) {
      shortcutConsumedRef.current = true;
      openCreateFromApiProduct(matched);
      window.history.replaceState({}, "", "/admin/catalogo");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, approvedApiProducts]);

  const currentParent = useMemo(
    () => items.find((i) => i.id === currentParentId) || null,
    [items, currentParentId]
  );

  const activeLevel = childLevel(currentParent?.level);

  const breadcrumbs = useMemo(() => {
    const trail: AdminCatalogItem[] = [];
    const visited = new Set<string>();
    let cur = currentParent;
    while (cur && !visited.has(cur.id)) {
      visited.add(cur.id);
      trail.unshift(cur);
      const pid = cur.parent_id;
      cur = pid ? items.find((x) => x.id === pid) || null : null;
    }
    return trail;
  }, [items, currentParent]);

  const levelItems = useMemo(
    () => items.filter((i) => i.parent_id === currentParentId),
    [items, currentParentId]
  );

  const modalParent = useMemo(
    () => items.find((i) => i.id === modalParentId) || null,
    [items, modalParentId]
  );
  const modalLevel = childLevel(modalParent?.level);

  // Todos los contenedores posibles excluyendo al propio ítem editado y a cualquiera de sus descendientes
  const containerOptions = useMemo(() => {
    const mapById = new Map(items.map((i) => [i.id, i]));

    function isDescendantOfEdited(node: AdminCatalogItem): boolean {
      if (!editingId) return false;
      const visited = new Set<string>();
      let cur: AdminCatalogItem | undefined = node;
      while (cur && !visited.has(cur.id)) {
        if (cur.id === editingId) return true;
        visited.add(cur.id);
        cur = cur.parent_id ? mapById.get(cur.parent_id) : undefined;
      }
      return false;
    }

    function buildPathLabel(node: AdminCatalogItem): string {
      const parts: string[] = [node.name];
      const visited = new Set<string>([node.id]);
      let cur = node.parent_id ? mapById.get(node.parent_id) : undefined;
      while (cur && !visited.has(cur.id)) {
        visited.add(cur.id);
        parts.unshift(cur.name);
        cur = cur.parent_id ? mapById.get(cur.parent_id) : undefined;
      }
      return parts.join(" → ");
    }

    return items
      .filter(
        (i) =>
          i.has_children &&
          i.level !== "subproduct" &&
          !isDescendantOfEdited(i)
      )
      .map((i) => ({
        id: i.id,
        level: i.level,
        label: buildPathLabel(i),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [items, editingId]);

  const rootCategories = useMemo(
    () => items.filter((i) => i.level === "category" && i.has_children),
    [items]
  );

  const subcatsForSelectedCat = useMemo(
    () =>
      catChoice && catChoice !== "__new__"
        ? items.filter(
            (i) => i.parent_id === catChoice && i.level === "subcategory" && i.has_children
          )
        : [],
    [items, catChoice]
  );

  const prodsForSelectedSub = useMemo(
    () =>
      subChoice && subChoice !== "__new__"
        ? items.filter(
            (i) => i.parent_id === subChoice && i.level === "product" && i.has_children
          )
        : [],
    [items, subChoice]
  );

  // Nivel efectivo que tendrá el elemento según el modo activo en el modal
  const effectiveModalLevel: CatalogLevel = useMemo(() => {
    if (routeMode === "builder" && !hasChildren) {
      if (!catDelegatesSub) return "subcategory";
      if (!prodDelegatesSubprod) return "product";
      return "subproduct";
    }
    return modalLevel;
  }, [routeMode, hasChildren, catDelegatesSub, prodDelegatesSubprod, modalLevel]);

  // Vista previa de la Dirección URL completa vinculada a toda la ruta
  const fullUrlPreview = useMemo(() => {
    const segments: string[] = [];
    if (routeMode === "builder" && !hasChildren) {
      const catSeg =
        catChoice === "__new__"
          ? slugify(newCatName || "categoria")
          : items.find((c) => c.id === catChoice)?.slug || "categoria";
      segments.push(catSeg);

      if (catDelegatesSub) {
        const subSeg =
          subChoice === "__new__"
            ? slugify(newSubName || "subcategoria")
            : items.find((s) => s.id === subChoice)?.slug || "subcategoria";
        segments.push(subSeg);

        if (prodDelegatesSubprod) {
          const prodSeg =
            prodParentChoice === "__new__"
              ? slugify(newProdParentName || "producto")
              : items.find((p) => p.id === prodParentChoice)?.slug || "producto";
          segments.push(prodSeg);
        }
      }
    } else if (modalParentId) {
      const mapById = new Map(items.map((i) => [i.id, i]));
      const visited = new Set<string>();
      let cur = mapById.get(modalParentId);
      const parentSegs: string[] = [];
      while (cur && !visited.has(cur.id)) {
        visited.add(cur.id);
        parentSegs.unshift(cur.slug);
        cur = cur.parent_id ? mapById.get(cur.parent_id) : undefined;
      }
      segments.push(...parentSegs);
    }
    segments.push(slugify(slug || name || "item"));
    return `/tienda/${segments.filter(Boolean).join("/")}`;
  }, [
    routeMode,
    hasChildren,
    catChoice,
    newCatName,
    catDelegatesSub,
    subChoice,
    newSubName,
    prodDelegatesSubprod,
    prodParentChoice,
    newProdParentName,
    modalParentId,
    items,
    slug,
    name,
  ]);

  // Descendientes directos/indirectos cuando se edita una carpeta contenedora (ej. "Gaming")
  const editedFolderChildren = useMemo(() => {
    if (!editingId || !hasChildren) return [];
    const mapById = new Map(items.map((i) => [i.id, i]));
    const result: { item: AdminCatalogItem; pathLabel: string }[] = [];

    for (const candidate of items) {
      if (candidate.id === editingId) continue;
      const visited = new Set<string>();
      const parts: string[] = [candidate.name];
      let cur = candidate.parent_id ? mapById.get(candidate.parent_id) : undefined;
      let insideEdited = false;
      while (cur && !visited.has(cur.id)) {
        visited.add(cur.id);
        parts.unshift(cur.name);
        if (cur.id === editingId) {
          insideEdited = true;
          break;
        }
        cur = cur.parent_id ? mapById.get(cur.parent_id) : undefined;
      }
      if (insideEdited) {
        result.push({ item: candidate, pathLabel: parts.join(" → ") });
      }
    }
    return result;
  }, [editingId, hasChildren, items]);

  function openCreate() {
    setEditingId(null);
    setModalParentId(currentParentId);
    setRouteMode("simple");
    setName("");
    setSlug("");
    setDescription("");
    setImageUrl("");
    setHasChildren(activeLevel === "category");
    setLinkedStock(false);
    setStockBatchId(batches[0]?.id || "");
    setExternalProvider(null);
    setExternalProductId(null);
    setExternalMeta({});
    setIsActive(true);
    setIsFeatured(false);
    setMinQuantity("1");
    setMaxQuantity("1");
    setCustomFontEnabled(false);
    setFontFamily("");
    setChipStyle({});
    setCostUsd("0.00");
    setPrices(
      Object.fromEntries(CUSTOMER_RANKS.map((r) => [r.value, "1.00"])) as Record<
        CustomerRank,
        string
      >
    );
    setCustomFields([]);
    setModalOpen(true);
  }

  function openCreateFromApiProduct(apiProd: ApprovedApiProduct) {
    setEditingId(null);
    setModalParentId(currentParentId);
    setRouteMode("builder");
    setCatChoice(rootCategories[0]?.id || "__new__");
    setNewCatName("");
    setCatDelegatesSub(false);
    setSubChoice("__new__");
    setNewSubName("");
    setProdDelegatesSubprod(false);
    setProdParentChoice("__new__");
    setNewProdParentName("");
    setName(apiProd.name);
    setSlug(slugify(apiProd.name));
    const providerLabel = getProviderLabel(apiProd.provider);
    setDescription(
      apiProd.section === "pin" || apiProd.section === "recharge"
        ? "Recarga directa por ID"
        : "Entrega digital inmediata"
    );
    setImageUrl(
      typeof apiProd.meta?.logo_url === "string" ? apiProd.meta.logo_url : ""
    );
    setHasChildren(false);
    setLinkedStock(false);
    setStockBatchId("");
    setExternalProvider(apiProd.provider);
    setExternalProductId(apiProd.external_product_id);
    setExternalMeta(apiProd.meta || {});
    setIsActive(true); // Visible al guardar a menos que el Admin desmarque la casilla
    setIsFeatured(false);
    setCostUsd(Number(apiProd.provider_price || 0).toFixed(2));
    setPrices(
      Object.fromEntries(
        CUSTOMER_RANKS.map((r) => [r.value, Number(apiProd.provider_price || 1).toFixed(2)])
      ) as Record<CustomerRank, string>
    );

    const reqs = describeApiOrderRequirements(
      apiProd.provider,
      apiProd.section,
      apiProd.meta
    );

    setCustomFields(reqs.suggestedFields);
    setModalOpen(true);
  }

  function openEdit(item: AdminCatalogItem) {
    setEditingId(item.id);
    setModalParentId(item.parent_id);

    // Pre-llenar el Constructor de Ruta si el ítem no es contenedor raíz
    if (!item.has_children && item.parent_id) {
      const parent1 = items.find((i) => i.id === item.parent_id);
      const parent2 = parent1?.parent_id ? items.find((i) => i.id === parent1.parent_id) : null;
      const parent3 = parent2?.parent_id ? items.find((i) => i.id === parent2.parent_id) : null;

      if (item.level === "subcategory" && parent1?.level === "category") {
        setRouteMode("builder");
        setCatChoice(parent1.id);
        setCatDelegatesSub(false);
        setProdDelegatesSubprod(false);
      } else if (item.level === "product" && parent1?.level === "subcategory" && parent2?.level === "category") {
        setRouteMode("builder");
        setCatChoice(parent2.id);
        setCatDelegatesSub(true);
        setSubChoice(parent1.id);
        setProdDelegatesSubprod(false);
      } else if (item.level === "subproduct" && parent1?.level === "product" && parent2?.level === "subcategory" && parent3?.level === "category") {
        setRouteMode("builder");
        setCatChoice(parent3.id);
        setCatDelegatesSub(true);
        setSubChoice(parent2.id);
        setProdDelegatesSubprod(true);
        setProdParentChoice(parent1.id);
      } else {
        setRouteMode("simple");
      }
    } else {
      setRouteMode("simple");
    }

    setName(item.name);
    setSlug(item.slug);
    setDescription(item.description || "");
    setImageUrl(item.image_url || "");
    setHasChildren(item.has_children);
    setLinkedStock(Boolean(item.stock_batch_id));
    setStockBatchId(item.stock_batch_id || batches[0]?.id || "");
    setExternalProvider(item.external_provider || null);
    setExternalProductId(item.external_product_id || null);
    setExternalMeta(item.external_meta || {});
    setIsActive(item.is_active);
    setIsFeatured(item.is_featured);
    const extraMeta = item as unknown as {
      min_quantity?: number;
      max_quantity?: number;
      font_family?: string | null;
      chip_style?: ChipStyleConfig | null;
    };
    const loadedMin = Math.max(1, Number(extraMeta.min_quantity || 1));
    const loadedMax = Math.max(loadedMin, Number(extraMeta.max_quantity || loadedMin));
    setMinQuantity(String(loadedMin));
    setMaxQuantity(String(loadedMax));
    setCustomFontEnabled(Boolean(extraMeta.font_family));
    setFontFamily(extraMeta.font_family || "");
    setChipStyle(extraMeta.chip_style || {});
    const pushMeta = item as unknown as {
      push_enabled?: boolean;
      push_trigger?: "paid" | "completed" | "both";
      push_title?: string | null;
      push_body?: string | null;
    };
    setPushEnabled(pushMeta.push_enabled !== false);
    setPushTrigger(pushMeta.push_trigger || "completed");
    setPushTitle(pushMeta.push_title || "¡Tu compra de {producto} está lista!");
    setPushBody(
      pushMeta.push_body || "Pedido {pedido}: {producto} fue procesado con éxito en ALV SHOP."
    );
    setCostUsd(item.cost_usd || "0.00");
    setPrices({
      ...(Object.fromEntries(CUSTOMER_RANKS.map((r) => [r.value, "0.00"])) as Record<
        CustomerRank,
        string
      >),
      ...(item.prices || {}),
    });
    setCustomFields(item.custom_fields || []);
    setModalOpen(true);
  }

  function autoFillPriceLadder() {
    const base = Number(prices.cliente_g4 || 0);
    if (base <= 0) return;
    const factors: Record<CustomerRank, number> = {
      cliente_g4: 1.0,
      cliente_g3: 0.98,
      cliente_g2: 0.96,
      cliente_g1: 0.94,
      cliente_especial: 0.92,
      revendedor_g4: 0.9,
      revendedor_g3: 0.88,
      revendedor_g2: 0.86,
      revendedor_g1: 0.84,
      revendedor_especial: 0.82,
    };
    const next = { ...prices };
    for (const r of CUSTOMER_RANKS) {
      next[r.value] = (base * factors[r.value]).toFixed(2);
    }
    setPrices(next);
  }

  function addPredefinedField(preset: "email" | "password" | "player_id" | "custom") {
    if (preset === "player_id") {
      setCustomFields((prev) => [
        ...prev,
        {
          label: "ID de Jugador",
          field_key: `player_id_${prev.length + 1}`,
          field_type: "player_id",
          validation: "numbers",
          is_required: true,
          max_length: 20,
          placeholder: "Ej: 123456789",
          use_player_validator: true,
        },
      ]);
    } else if (preset === "email") {
      setCustomFields((prev) => [
        ...prev,
        {
          label: "Correo Electrónico",
          field_key: `correo_${prev.length + 1}`,
          field_type: "email",
          validation: "email",
          is_required: true,
          max_length: 100,
          placeholder: "cliente@correo.com",
          use_player_validator: false,
        },
      ]);
    } else if (preset === "password") {
      setCustomFields((prev) => [
        ...prev,
        {
          label: "Clave de Cuenta",
          field_key: `clave_${prev.length + 1}`,
          field_type: "password",
          validation: "any",
          is_required: true,
          max_length: 60,
          placeholder: "Clave de acceso",
          use_player_validator: false,
        },
      ]);
    } else {
      setCustomFields((prev) => [
        ...prev,
        {
          label: "Dato Personalizado",
          field_key: `campo_${prev.length + 1}`,
          field_type: "custom",
          validation: "alphanumeric",
          is_required: true,
          max_length: 100,
          placeholder: "",
          use_player_validator: false,
        },
      ]);
    }
  }

  async function createContainerNode(
    parentId: string | null,
    level: CatalogLevel,
    nodeName: string
  ): Promise<string> {
    const clean = nodeName.trim();
    const existing = items.find(
      (i) =>
        i.parent_id === parentId &&
        i.level === level &&
        i.name.toLowerCase() === clean.toLowerCase()
    );
    if (existing) return existing.id;

    const res = await fetch("/api/admin/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parentId,
        level,
        name: clean,
        slug: slugify(clean),
        hasChildren: true,
        isActive: true,
        isFeatured: level === "category",
      }),
    });
    const d = await res.json();
    if (!res.ok || !d.id) {
      throw new Error(d.error || `No se pudo crear ${clean}`);
    }
    return d.id as string;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      let targetParentId = modalParentId;
      let targetLevel = modalLevel;

      // Si usa el Constructor de Ruta (solo en ítems finales vendibles)
      if (!hasChildren && routeMode === "builder") {
        let resolvedCatId: string;
        if (catChoice === "__new__") {
          if (!newCatName.trim()) {
            throw new Error("Escribe el nombre personalizado de la Categoría.");
          }
          resolvedCatId = await createContainerNode(null, "category", newCatName);
        } else {
          resolvedCatId = catChoice;
        }

        if (!catDelegatesSub) {
          targetParentId = resolvedCatId;
          targetLevel = "subcategory";
        } else {
          let resolvedSubId: string;
          if (subChoice === "__new__") {
            if (!newSubName.trim()) {
              throw new Error("Escribe el nombre personalizado de la Subcategoría.");
            }
            resolvedSubId = await createContainerNode(
              resolvedCatId,
              "subcategory",
              newSubName
            );
          } else {
            resolvedSubId = subChoice;
          }

          if (!prodDelegatesSubprod) {
            targetParentId = resolvedSubId;
            targetLevel = "product";
          } else {
            let resolvedProdId: string;
            if (prodParentChoice === "__new__") {
              if (!newProdParentName.trim()) {
                throw new Error("Escribe el nombre del Producto contenedor para el Subproducto.");
              }
              resolvedProdId = await createContainerNode(
                resolvedSubId,
                "product",
                newProdParentName
              );
            } else {
              resolvedProdId = prodParentChoice;
            }
            targetParentId = resolvedProdId;
            targetLevel = "subproduct";
          }
        }
      }

      const res = await fetch("/api/admin/catalog", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId,
          parentId: targetParentId,
          level: targetLevel,
          name: name.trim(),
          slug: slugify(slug || name),
          description: description.trim() || null,
          imageUrl: imageUrl || null,
          hasChildren: targetLevel === "subproduct" ? false : hasChildren,
          stockBatchId: !hasChildren && linkedStock ? stockBatchId || null : null,
          externalProvider: !hasChildren ? externalProvider : null,
          externalProductId: !hasChildren ? externalProductId : null,
          externalMeta: !hasChildren ? externalMeta : {},
          isActive,
          isFeatured,
          minQuantity: Math.max(1, Number(minQuantity) || 1),
          maxQuantity: Math.max(Math.max(1, Number(minQuantity) || 1), Number(maxQuantity) || 1),
          fontFamily: customFontEnabled && fontFamily ? fontFamily : null,
          chipStyle,
          pushEnabled,
          pushTrigger,
          pushTitle,
          pushBody,
          costUsd,
          prices: hasChildren ? null : prices,
          customFields: hasChildren ? [] : customFields,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Error al guardar elemento");

      toast.success("Elemento y ruta del catálogo guardados correctamente.");
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("¿Eliminar este elemento del catálogo?")) return;
    const res = await fetch(`/api/admin/catalog?id=${id}`, { method: "DELETE" });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "No se puede eliminar si tiene subniveles o pedidos.");
      return;
    }
    toast.success("Elemento eliminado.");
    await loadData();
  }

  async function toggleVisibility(id: string, nextActive: boolean) {
    const res = await fetch("/api/admin/catalog", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive: nextActive }),
    });
    if (res.ok) {
      toast.success(nextActive ? "Elemento visible al público." : "Elemento oculto al público.");
      await loadData();
    }
  }

  async function toggleAllCatalog(nextActive: boolean) {
    if (
      !confirm(
        nextActive
          ? "¿Hacer visible TODO el catálogo para el público?"
          : "¿Ocultar TODO el catálogo para el público?"
      )
    ) {
      return;
    }
    const res = await fetch("/api/admin/catalog", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "all", isActive: nextActive }),
    });
    if (res.ok) {
      toast.success(
        nextActive
          ? "Todo el catálogo ahora es visible al público."
          : "Todo el catálogo quedó oculto al público."
      );
      await loadData();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white">
            5.5 Catálogo Multinivel · {LEVEL_LABELS[activeLevel]}
          </h1>
          <p className="text-xs text-slate-400">
            Navegación secuencial aislada (Categorías → Subcategorías → Productos → Subproductos) y control de visibilidad al público
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleAllCatalog(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 px-3 py-2 text-xs font-bold text-emerald-300"
          >
            <Eye className="h-3.5 w-3.5" /> Mostrar Todo
          </button>
          <button
            type="button"
            onClick={() => toggleAllCatalog(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 border border-slate-700 hover:border-rose-500/40 px-3 py-2 text-xs font-bold text-slate-300 hover:text-rose-300"
          >
            <EyeOff className="h-3.5 w-3.5" /> Ocultar Todo
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2.5 text-xs font-extrabold text-white"
          >
            <Plus className="h-4 w-4" /> Crear en {LEVEL_LABELS[activeLevel]}
          </button>
        </div>
      </div>

      {/* Ruta de subniveles aislados */}
      <nav className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-xs">
        <button
          type="button"
          onClick={() => setCurrentParentId(null)}
          className="inline-flex items-center gap-1 font-bold text-sky-400 hover:text-white"
        >
          <Home className="h-3.5 w-3.5" /> Categorías Raíz
        </button>
        {breadcrumbs.map((b) => (
          <React.Fragment key={b.id}>
            <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
            <button
              type="button"
              onClick={() => setCurrentParentId(b.id)}
              className="font-semibold text-slate-200 hover:text-sky-400"
            >
              {b.name}
            </button>
          </React.Fragment>
        ))}
      </nav>

      {/* Bandeja de Productos Aprobados desde 5.13 Integraciones separados por API */}
      {approvedApiProducts.length > 0 && (
        <section className="alv-card rounded-2xl p-4 space-y-3 border border-sky-500/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-black uppercase tracking-wider text-sky-400">
                Productos Aprobados de APIs · Separados por Proveedor · Ubicar en {LEVEL_LABELS[activeLevel]}
              </h2>
              <p className="text-[11px] text-slate-400">
                Cada producto conserva su proveedor exacto (<code>provider + external_product_id</code>) y nunca se mezcla con otra API.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
              {(
                [
                  { id: "all", label: `Todas (${approvedApiProducts.length})`, activeCls: "bg-sky-600 text-white" },
                  {
                    id: "recargas_america",
                    label: `RecargasAmérica (${approvedApiProducts.filter((a) => a.provider === "recargas_america").length})`,
                    activeCls: "bg-emerald-600 text-white",
                  },
                  {
                    id: "hexz",
                    label: `Hexz (${approvedApiProducts.filter((a) => a.provider === "hexz").length})`,
                    activeCls: "bg-violet-600 text-white",
                  },
                  {
                    id: "rels_store",
                    label: `Rels Store (${approvedApiProducts.filter((a) => a.provider === "rels_store").length})`,
                    activeCls: "bg-blue-600 text-white",
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setApprovedProviderFilter(tab.id)}
                  className={`rounded-full px-2.5 py-1 border transition ${
                    approvedProviderFilter === tab.id
                      ? `${tab.activeCls} border-transparent`
                      : "bg-[#0D1117] border-slate-700 text-slate-300 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
            {approvedApiProducts
              .filter(
                (ap) =>
                  approvedProviderFilter === "all" || ap.provider === approvedProviderFilter
              )
              .map((ap) => {
                const alreadyPlaced = items.some(
                  (it) =>
                    it.external_provider === ap.provider &&
                    it.external_product_id === ap.external_product_id
                );
                const reqs = describeApiOrderRequirements(ap.provider, ap.section, ap.meta);
                const providerBadgeCls =
                  ap.provider === "recargas_america"
                    ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                    : ap.provider === "hexz"
                    ? "bg-violet-500/15 border-violet-500/35 text-violet-300"
                    : "bg-sky-500/15 border-sky-500/35 text-sky-300";

                return (
                  <div
                    key={ap.id}
                    className="rounded-xl bg-[#0D1117] border border-slate-800 p-3 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase ${providerBadgeCls}`}
                        >
                          {getProviderLabel(ap.provider)}
                        </span>
                        {alreadyPlaced && (
                          <span className="text-[10px] text-emerald-400 font-bold">
                            ✓ En catálogo
                          </span>
                        )}
                      </div>
                      <p className="font-bold text-white truncate">{ap.name}</p>
                      <p className="text-[10px] text-slate-400">
                        {ap.section.toUpperCase()} · {ap.provider_price} {ap.provider_currency}
                      </p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {reqs.summaryBadges.slice(0, 3).map((b, i) => (
                          <span
                            key={i}
                            className="rounded bg-sky-500/10 border border-sky-500/25 px-1.5 py-0.5 text-[9px] text-sky-300"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreateFromApiProduct(ap)}
                      className="w-full rounded-lg bg-[#0066FF] hover:bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      + Agregar aquí (campos auto-llenados)
                    </button>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {loading ? (
        <div className="py-16 text-center text-sky-400">
          <Loader2 className="h-6 w-6 animate-spin mx-auto" />
        </div>
      ) : levelItems.length === 0 ? (
        <div className="alv-card rounded-2xl p-10 text-center text-xs text-slate-400">
          Este nivel está vacío. Crea el primer elemento con el botón superior.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {levelItems.map((item) => {
            const batch = batches.find((b) => b.id === item.stock_batch_id);
            return (
              <div
                key={item.id}
                className="alv-card rounded-2xl p-4 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className="h-14 w-14 rounded-xl bg-[#0D1117] border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                    {item.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.image_url} alt={item.name} className="h-full w-full object-cover" />
                    ) : item.has_children ? (
                      <FolderOpen className="h-6 w-6 text-sky-400" />
                    ) : (
                      <Package className="h-6 w-6 text-emerald-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-black text-white truncate">{item.name}</h3>
                      {!item.is_active && (
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">
                          OCULTO
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {item.has_children
                        ? "Contenedor de subnivel"
                        : `Ítem vendible · Base $${item.prices?.cliente_g4 || "0.00"} USD`}
                    </p>
                    {batch && (
                      <p className="text-[11px] text-emerald-300 font-semibold mt-1">
                        Vinculado a Stock: {batch.name} ({batch.available} disp.)
                      </p>
                    )}
                    {item.external_product_id && (
                      <p className="text-[11px] text-sky-300 font-semibold mt-1">
                        API Vinculada: {getProviderLabel(item.external_provider)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                  {item.has_children ? (
                    <button
                      type="button"
                      onClick={() => setCurrentParentId(item.id)}
                      className="text-xs font-extrabold text-sky-400 hover:text-sky-300 flex items-center gap-1"
                    >
                      Entrar al subnivel <ChevronRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      {item.custom_fields?.length || 0} campos al cliente
                    </span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleVisibility(item.id, !item.is_active)}
                      title={item.is_active ? "Ocultar al público" : "Mostrar al público"}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold ${
                        item.is_active
                          ? "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                          : "bg-slate-800 text-slate-400 hover:text-white"
                      }`}
                    >
                      {item.is_active ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      <span>{item.is_active ? "Público" : "Oculto"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Crear / Editar Elemento Multinivel */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editingId ? "Editar" : "Nuevo"} ${LEVEL_SINGULAR[effectiveModalLevel]}`}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {/* Si está editando una carpeta contenedora (ej. Categoría "Gaming"), mostrar acceso directo a sus subniveles y productos */}
          {editingId && hasChildren && editedFolderChildren.length > 0 && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-3.5 space-y-2 text-xs">
              <p className="font-bold text-sky-300">
                Estás editando la carpeta {LEVEL_SINGULAR[effectiveModalLevel]} &quot;{name}&quot;. ¿Querías editar uno de los productos o subcategorías que están adentro?
              </p>
              <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto">
                {editedFolderChildren.map(({ item: child, pathLabel }) => (
                  <div
                    key={child.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#0D1117] border border-slate-800 px-3 py-1.5"
                  >
                    <span className="text-slate-200 truncate">
                      {pathLabel}{" "}
                      <span className="text-[10px] text-slate-500">
                        ({LEVEL_SINGULAR[child.level]})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openEdit(child)}
                      className="rounded-md bg-[#0066FF] hover:bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white shrink-0"
                    >
                      Editar este {LEVEL_SINGULAR[child.level]} →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Selector / Constructor de Ubicación: solo muestra Personalizar Ruta cuando NO es una carpeta contenedora */}
          <div className="rounded-xl bg-[#0D1117] border border-sky-500/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-black uppercase tracking-wider text-sky-400">
                Ubicación en el Catálogo
              </label>
              {!hasChildren && (
                <div className="inline-flex rounded-lg bg-[#111827] p-0.5 border border-slate-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setRouteMode("builder")}
                    className={`px-2.5 py-1 rounded-md font-bold ${
                      routeMode === "builder" ? "bg-[#0066FF] text-white" : "text-slate-400"
                    }`}
                  >
                    Personalizar Ruta
                  </button>
                  <button
                    type="button"
                    onClick={() => setRouteMode("simple")}
                    className={`px-2.5 py-1 rounded-md font-bold ${
                      routeMode === "simple" ? "bg-[#0066FF] text-white" : "text-slate-400"
                    }`}
                  >
                    Nivel Directo
                  </button>
                </div>
              )}
            </div>

            {!hasChildren && routeMode === "builder" ? (
              <div className="space-y-3 text-xs">
                {/* 1. Categoría */}
                <div className="space-y-1.5 rounded-xl bg-[#111827] p-3 border border-slate-800">
                  <label className="font-bold text-white block">1. Categoría Principal</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={catChoice}
                      onChange={(e) => {
                        setCatChoice(e.target.value);
                        setSubChoice("__new__");
                        setProdParentChoice("__new__");
                      }}
                      className="rounded-lg bg-[#0D1117] border border-slate-700 px-3 py-2 text-white"
                    >
                      <option value="__new__">+ Crear nueva categoría personalizada...</option>
                      {rootCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          Usar existente: {c.name}
                        </option>
                      ))}
                    </select>
                    {catChoice === "__new__" && (
                      <input
                        type="text"
                        required
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="Nombre de Categoría (ej: Free Fire)"
                        className="rounded-lg bg-[#0D1117] border border-sky-500/40 px-3 py-2 text-white"
                      />
                    )}
                  </div>

                  <label className="flex items-center gap-2 pt-1 text-sky-300 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={catDelegatesSub}
                      onChange={(e) => {
                        setCatDelegatesSub(e.target.checked);
                        if (!e.target.checked) setProdDelegatesSubprod(false);
                      }}
                    />
                    <span>¿Esta categoría delega a una Subcategoría? (Ej: Pines / Recargas ID)</span>
                  </label>
                </div>

                {/* 2. Subcategoría */}
                {catDelegatesSub && (
                  <div className="space-y-1.5 rounded-xl bg-[#111827] p-3 border border-slate-800">
                    <label className="font-bold text-white block">2. Subcategoría</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={subChoice}
                        onChange={(e) => {
                          setSubChoice(e.target.value);
                          setProdParentChoice("__new__");
                        }}
                        className="rounded-lg bg-[#0D1117] border border-slate-700 px-3 py-2 text-white"
                      >
                        <option value="__new__">+ Crear nueva subcategoría personalizada...</option>
                        {subcatsForSelectedCat.map((s) => (
                          <option key={s.id} value={s.id}>
                            Usar existente: {s.name}
                          </option>
                        ))}
                      </select>
                      {subChoice === "__new__" && (
                        <input
                          type="text"
                          required
                          value={newSubName}
                          onChange={(e) => setNewSubName(e.target.value)}
                          placeholder="Nombre de Subcategoría (ej: Pines)"
                          className="rounded-lg bg-[#0D1117] border border-sky-500/40 px-3 py-2 text-white"
                        />
                      )}
                    </div>

                    <label className="flex items-center gap-2 pt-1 text-amber-300 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodDelegatesSubprod}
                        onChange={(e) => setProdDelegatesSubprod(e.target.checked)}
                      />
                      <span>¿El Producto delega a un Subproducto? (4.º nivel)</span>
                    </label>
                  </div>
                )}

                {/* 3. Producto contenedor (si delega a Subproducto) */}
                {catDelegatesSub && prodDelegatesSubprod && (
                  <div className="space-y-1.5 rounded-xl bg-[#111827] p-3 border border-amber-500/30">
                    <label className="font-bold text-amber-200 block">
                      3. Producto Padre (este ítem se guardará dentro como Subproducto)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={prodParentChoice}
                        onChange={(e) => setProdParentChoice(e.target.value)}
                        className="rounded-lg bg-[#0D1117] border border-slate-700 px-3 py-2 text-white"
                      >
                        <option value="__new__">+ Crear nuevo Producto padre...</option>
                        {prodsForSelectedSub.map((p) => (
                          <option key={p.id} value={p.id}>
                            Usar existente: {p.name}
                          </option>
                        ))}
                      </select>
                      {prodParentChoice === "__new__" && (
                        <input
                          type="text"
                          required
                          value={newProdParentName}
                          onChange={(e) => setNewProdParentName(e.target.value)}
                          placeholder="Nombre del Producto padre (ej: Diamantes Bonus)"
                          className="rounded-lg bg-[#0D1117] border border-amber-500/40 px-3 py-2 text-white"
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* Vista previa de la ruta final */}
                <p className="text-[11px] text-emerald-300 font-semibold">
                  Ruta resultante:{" "}
                  {[
                    catChoice === "__new__"
                      ? newCatName.trim() || "[Nueva Categoría]"
                      : rootCategories.find((c) => c.id === catChoice)?.name || "Categoría",
                    catDelegatesSub
                      ? subChoice === "__new__"
                        ? newSubName.trim() || "[Nueva Subcategoría]"
                        : subcatsForSelectedCat.find((s) => s.id === subChoice)?.name || "Subcategoría"
                      : null,
                    catDelegatesSub && prodDelegatesSubprod
                      ? prodParentChoice === "__new__"
                        ? newProdParentName.trim() || "[Nuevo Producto Padre]"
                        : prodsForSelectedSub.find((p) => p.id === prodParentChoice)?.name || "Producto"
                      : null,
                    name.trim() || "[Este Producto]",
                  ]
                    .filter(Boolean)
                    .join(" → ")}
                </p>
              </div>
            ) : (
              <select
                value={modalParentId || ""}
                onChange={(e) => {
                  const nextPid = e.target.value || null;
                  setModalParentId(nextPid);
                  const nextParent = items.find((i) => i.id === nextPid);
                  if (childLevel(nextParent?.level) === "subproduct") {
                    setHasChildren(false);
                  }
                }}
                className="w-full rounded-xl bg-[#111827] border border-slate-700 px-3 py-2 text-xs text-white focus:border-[#0066FF] focus:outline-none"
              >
                <option value="">Raíz (Se guardará como Categoría Principal)</option>
                {containerOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    Dentro de: {opt.label} → (se guardará como {LEVEL_LABELS[childLevel(opt.level)]})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-300">
                Nombre de este {LEVEL_SINGULAR[effectiveModalLevel]} *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setSlug(slugify(e.target.value));
                }}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">
                Dirección URL completa (generada automáticamente)
              </label>
              <div className="mt-1 w-full rounded-xl bg-[#0D1117]/70 border border-slate-800 px-3 py-2 text-xs font-mono text-sky-300 truncate">
                {fullUrlPreview}
              </div>
            </div>
          </div>

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descripción breve (opcional)"
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-xs text-white"
          />

          <ImageInput
            label="Fotografía / Icono (PNG, JPG, SVG o Enlace Externo)"
            bucket="public"
            folder="catalog"
            value={imageUrl}
            onChange={setImageUrl}
          />

          {/* Casillas (Checkboxes) de Nivel y Vinculación a Stock */}
          <div className="rounded-xl bg-[#0D1117] border border-sky-500/25 p-4 space-y-3 text-xs">
            {modalLevel !== "subproduct" && (
              <label className="flex items-center gap-2.5 font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasChildren}
                  onChange={(e) => {
                    setHasChildren(e.target.checked);
                    if (e.target.checked) setLinkedStock(false);
                  }}
                />
                <span>¿Se deriva a un subnivel? (Desmarcar si es un ítem final vendible)</span>
              </label>
            )}

            {!hasChildren && (
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2.5 font-bold text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={linkedStock}
                    onChange={(e) => setLinkedStock(e.target.checked)}
                  />
                  <span>¿Este ítem estará vinculado a un Stock Streaming automático?</span>
                </label>

                {linkedStock && (
                  <select
                    value={stockBatchId}
                    onChange={(e) => setStockBatchId(e.target.value)}
                    className="w-full rounded-xl bg-[#111827] border border-emerald-500/40 px-3 py-2 text-xs text-white"
                  >
                    <option value="">Selecciona lote de Stock Streaming...</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.service} · {b.name} ({b.available} disponibles)
                      </option>
                    ))}
                  </select>
                )}

                {approvedApiProducts.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <label className="text-[11px] font-bold text-sky-300 block">
                      Producto aprobado de API vinculado (opcional — Hexz / RecargasAmérica / Rels Store)
                    </label>
                    <select
                      value={
                        externalProvider && externalProductId
                          ? `${externalProvider}::${externalProductId}`
                          : ""
                      }
                      onChange={(e) => {
                        const [prov, prodId] = e.target.value.split("::");
                        const found = approvedApiProducts.find(
                          (a) => a.provider === prov && a.external_product_id === prodId
                        );
                        if (found) {
                          setExternalProvider(found.provider);
                          setExternalProductId(found.external_product_id);
                          setExternalMeta(found.meta || {});
                          const reqs = describeApiOrderRequirements(
                            found.provider,
                            found.section,
                            found.meta
                          );
                          if (customFields.length === 0 && reqs.suggestedFields.length > 0) {
                            setCustomFields(reqs.suggestedFields);
                          }
                        } else {
                          setExternalProvider(null);
                          setExternalProductId(null);
                          setExternalMeta({});
                        }
                      }}
                      className="w-full rounded-xl bg-[#111827] border border-sky-500/40 px-3 py-2 text-xs text-white"
                    >
                      <option value="">Sin vinculación a API externa</option>
                      {approvedApiProducts.map((ap) => (
                        <option
                          key={ap.id}
                          value={`${ap.provider}::${ap.external_product_id}`}
                        >
                          [{getProviderLabel(ap.provider)} · {ap.section.toUpperCase()}] {ap.name} ({ap.provider_price} {ap.provider_currency})
                        </option>
                      ))}
                    </select>

                    {externalProvider && externalProductId && (() => {
                      const matched = approvedApiProducts.find(
                        (a) =>
                          a.provider === externalProvider &&
                          a.external_product_id === externalProductId
                      );
                      const reqs = describeApiOrderRequirements(
                        externalProvider,
                        matched?.section || String(externalMeta?.section || externalMeta?.type || ""),
                        externalMeta
                      );
                      return (
                        <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-3 space-y-2 text-[11px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold text-sky-300">
                              Requisitos de pedido detectados ({reqs.providerLabel})
                            </span>
                            {reqs.suggestedFields.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomFields(reqs.suggestedFields);
                                  toast.success(
                                    `${reqs.suggestedFields.length} campo(s) autocompletados desde ${reqs.providerLabel}.`
                                  );
                                }}
                                className="rounded-lg bg-sky-600 hover:bg-sky-500 px-2.5 py-1 text-[10px] font-bold text-white"
                              >
                                Autocompletar campos ({reqs.suggestedFields.length})
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {reqs.summaryBadges.map((b, i) => (
                              <span
                                key={i}
                                className="rounded-md bg-[#0D1117] border border-sky-500/30 px-2 py-0.5 text-[10px] font-semibold text-sky-200"
                              >
                                {b}
                              </span>
                            ))}
                          </div>
                          {reqs.notes.map((n, i) => (
                            <p key={i} className="text-[10px] text-amber-200/90">
                              • {n}
                            </p>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-5 pt-1">
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>Visible en tienda</span>
              </label>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                <span>Destacar en Home</span>
              </label>
            </div>
          </div>

          {/* Precios por los 10 Grados y Constructor de Campos si es vendible */}
          {!hasChildren && (
            <>
              <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-sky-400">
                    Matriz de Precios USD por Rango (Clientes y Revendedores)
                  </h4>
                  <button
                    type="button"
                    onClick={autoFillPriceLadder}
                    className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-bold text-sky-300"
                  >
                    Autocalcular escalera desde Cliente G4
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {CUSTOMER_RANKS.map((r) => (
                    <div key={r.value}>
                      <label className="text-[10px] text-slate-400 block truncate">
                        {r.label}
                      </label>
                      <input
                        type="number"
                        step="0.000001"
                        min="0"
                        required
                        value={prices[r.value] || "0.00"}
                        onChange={(e) =>
                          setPrices((prev) => ({ ...prev, [r.value]: e.target.value }))
                        }
                        className="mt-0.5 w-full rounded-lg bg-[#111827] border border-slate-700 px-2 py-1.5 text-xs font-mono text-white"
                      />
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-800 max-w-xs">
                  <label className="text-[11px] text-slate-400">
                    Costo interno USD (privado para Dashboard de ganancias)
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    min="0"
                    value={costUsd}
                    onChange={(e) => setCostUsd(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-[#111827] border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white"
                  />
                </div>
              </div>

              {/* Constructor de Campos Personalizados */}
              <div className="rounded-xl bg-[#0D1117] border border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-sky-400">
                    Constructor de Campos Personalizados (Inputs del Cliente)
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => addPredefinedField("player_id")}
                      className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-bold text-amber-300"
                    >
                      + ID Jugador
                    </button>
                    <button
                      type="button"
                      onClick={() => addPredefinedField("email")}
                      className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-bold text-sky-300"
                    >
                      + Correo
                    </button>
                    <button
                      type="button"
                      onClick={() => addPredefinedField("password")}
                      className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-200"
                    >
                      + Clave
                    </button>
                    <button
                      type="button"
                      onClick={() => addPredefinedField("custom")}
                      className="rounded-lg bg-[#0066FF] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      + Campo Dinámico
                    </button>
                  </div>
                </div>

                {customFields.map((f, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl bg-[#111827] p-2.5 border border-slate-800 text-xs"
                  >
                    <input
                      type="text"
                      value={f.label}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCustomFields((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, label: v, field_key: slugify(v).replace(/-/g, "_") || `campo_${idx}` }
                              : x
                          )
                        );
                      }}
                      placeholder="Etiqueta del dato"
                      className="sm:col-span-4 rounded-lg bg-[#0D1117] border border-slate-700 px-2.5 py-1.5 text-white"
                    />
                    <select
                      value={f.validation}
                      onChange={(e) =>
                        setCustomFields((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, validation: e.target.value as FieldValidation } : x
                          )
                        )
                      }
                      className="sm:col-span-4 rounded-lg bg-[#0D1117] border border-slate-700 px-2 py-1.5 text-white"
                    >
                      <option value="numbers">Solo números</option>
                      <option value="letters">Solo letras</option>
                      <option value="alphanumeric">Alfanumérico / Ambas</option>
                      <option value="email">Formato correo</option>
                      <option value="any">Texto libre</option>
                    </select>
                    <label className="sm:col-span-3 flex items-center gap-1.5 text-[11px] text-amber-300">
                      <input
                        type="checkbox"
                        checked={f.use_player_validator}
                        onChange={(e) =>
                          setCustomFields((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, use_player_validator: e.target.checked } : x
                            )
                          )
                        }
                      />
                      <span>Validador ID</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomFields((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="sm:col-span-1 text-rose-400 hover:text-rose-300 flex justify-end"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Notificación Push Vinculada al Producto / Subproducto */}
              <div className="rounded-2xl bg-[#0D1117] border border-emerald-500/25 p-4 space-y-3">
                <div>
                  <p className="text-xs font-black text-emerald-300">
                    Cantidad entregable por pedido (Mínimo / Máximo)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Déjalo en 1 y 1 para recargas individuales. Para fragmentos, cajas u otros ítems por volumen, define el mínimo (ej. 10) y máximo permitido.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-300">
                      Mínimo por pedido
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={minQuantity}
                      onChange={(e) => {
                        const v = e.target.value;
                        setMinQuantity(v);
                        if (Number(v) > Number(maxQuantity || 1)) {
                          setMaxQuantity(v);
                        }
                      }}
                      className="mt-1 w-full rounded-xl bg-[#111827] border border-slate-800 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-300">
                      Máximo por pedido
                    </label>
                    <input
                      type="number"
                      min={Math.max(1, Number(minQuantity) || 1)}
                      max={10000}
                      value={maxQuantity}
                      onChange={(e) => setMaxQuantity(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#111827] border border-slate-800 px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Notificación Push Vinculada al Producto / Subproducto */}
              <div className="rounded-2xl bg-[#0D1117] border border-sky-500/25 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-sky-300">
                      Notificación Push vinculada a este ítem
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Se enviará al cliente (estilo WhatsApp) al comprar este producto/subproducto.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pushEnabled}
                        onChange={(e) => setPushEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[#0066FF]"
                      />
                      Activa
                    </label>
                    <select
                      value={pushTrigger}
                      onChange={(e) =>
                        setPushTrigger(e.target.value as "paid" | "completed" | "both")
                      }
                      className="rounded-lg bg-[#111827] border border-slate-700 px-2 py-1 text-[11px] text-white"
                    >
                      <option value="completed">Al completar</option>
                      <option value="paid">Al pagar</option>
                      <option value="both">Ambos</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400">Título Push</label>
                    <input
                      type="text"
                      value={pushTitle}
                      onChange={(e) => setPushTitle(e.target.value)}
                      placeholder="¡Tu compra de {producto} está lista!"
                      className="mt-1 w-full rounded-xl bg-[#111827] border border-slate-800 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400">Mensaje Push</label>
                    <input
                      type="text"
                      value={pushBody}
                      onChange={(e) => setPushBody(e.target.value)}
                      placeholder="Pedido {pedido}: {producto} fue procesado."
                      className="mt-1 w-full rounded-xl bg-[#111827] border border-slate-800 px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Casilla para personalizar tipografía del elemento del catálogo */}
          <div className="rounded-2xl bg-[#0D1117] border border-slate-800 p-4 space-y-3">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={customFontEnabled}
                onChange={(e) => {
                  setCustomFontEnabled(e.target.checked);
                  if (e.target.checked && !fontFamily) setFontFamily("Poppins");
                }}
                className="h-4 w-4 accent-[#0066FF]"
              />
              <span>Personalizar tipografía de este elemento en el catálogo</span>
            </label>
            {customFontEnabled && (
              <FontPicker
                label="Tipografía del elemento (clic para ver ejemplos)"
                value={fontFamily}
                onChange={setFontFamily}
                previewText={name.trim() || "Free Fire · 100 + 10 Diamantes"}
                allowInherit
              />
            )}
          </div>

          {/* Personalización de Etiqueta / Cápsula (abre modal dedicado) */}
          <div className="rounded-2xl bg-[#0D1117] border border-sky-500/25 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-black text-sky-300">
                Etiqueta / Cápsula en Tienda (Categoría, Subcategoría o Producto)
              </p>
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold border"
                  style={{
                    backgroundColor: chipStyle.bg || "#111827",
                    color: chipStyle.text || "#E2E8F0",
                    borderColor: chipStyle.border || "#1E293B",
                  }}
                >
                  {chipStyle.icon && <span>{chipStyle.icon}</span>}
                  <span>{chipStyle.label?.trim() || name.trim() || "Vista previa"}</span>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setChipModalOpen(true)}
              className="rounded-xl bg-sky-500/15 border border-sky-500/40 hover:bg-sky-500/25 px-3.5 py-2 text-xs font-extrabold text-sky-300"
            >
              Personalizar Etiqueta
            </button>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50"
          >
            {saving ? "Guardando..." : "Guardar Elemento del Catálogo"}
          </button>
        </form>
      </Modal>

      <ChipStyleModal
        open={chipModalOpen}
        onClose={() => setChipModalOpen(false)}
        itemName={name.trim()}
        value={chipStyle}
        onChange={setChipStyle}
      />
    </div>
  );
}

import React from "react";
import { HomeClient } from "@/components/store/HomeClient";
import { getCachedHomeCatalog } from "@/lib/cache/site-config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { categories, featuredSellable } = await getCachedHomeCatalog();
  return (
    <HomeClient
      initialCategories={categories}
      initialFeatured={featuredSellable}
    />
  );
}

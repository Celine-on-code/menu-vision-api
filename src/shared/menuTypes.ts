export type DistrictZone = 'ximending' | 'daan' | 'other';

export interface MenuPriceVariant {
  label: string;
  price: number;
}

export interface MenuCustomizationOption {
  label: string;
  price_delta: number;
}

export interface MenuCustomizationGroup {
  id: string;
  name: string;
  selection_type: 'single' | 'multiple';
  required: boolean;
  options: MenuCustomizationOption[];
}

export interface MenuItem {
  id: string;
  name: string;
  english_name?: string;
  description?: string;
  base_price: number;
  variants: MenuPriceVariant[];
  customization_group_ids: string[];
  tags: string[];
  confidence: number;
  needs_review: boolean;
  review_note?: string;
}

export interface MenuCategory {
  id: string;
  name: string;
  display_order: number;
  items: MenuItem[];
}

export interface StoreProfile {
  store_name: string;
  store_type: string;
  inferred_district_style: string;
  currency: string;
  confidence_overall: number;
}

export interface ExtractionSummary {
  total_categories: number;
  total_items: number;
  total_customization_groups: number;
  review_required_count: number;
  warnings: string[];
}

export interface ParsedMenuResponse {
  store_profile: StoreProfile;
  categories: MenuCategory[];
  customization_groups: MenuCustomizationGroup[];
  raw_notes: string[];
  extraction_summary: ExtractionSummary;
}

export interface ParseMenuApiMetadata {
  request_id: string;
  model: string;
  processing_ms: number;
  district: DistrictZone;
  timestamp: string;
}

export interface ParseMenuApiResult {
  success: true;
  metadata: ParseMenuApiMetadata;
  data: ParsedMenuResponse;
}

export interface ParseMenuApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: string;
  };
}

export type AbjeeStoreItem = {
  id: string;
  title: string;
  description: string;
  price: number;
  currency?: string;
  image2dUrl: string;
  image3dUrl?: string;
  image3dFileName?: string;
  hasSizes?: boolean;
  isActive: boolean;
  priority: number;
  updatedAt?: number;
  createdAt?: number;
};

export type AbjeeStoreItemForm = Omit<AbjeeStoreItem, 'id' | 'updatedAt' | 'createdAt'>;

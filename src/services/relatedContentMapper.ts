import type { ContentSearchItem, RelatedContentItem } from '../types/contentTypes';
import { isLearningPathCategory } from '../utils/isLearningPath';

const RELATED_CONTENT_LIMIT = 3;
const COLLECTION_MIME = 'application/vnd.ekstep.content-collection';

function cardTypeOf(item: ContentSearchItem): RelatedContentItem['cardType'] {
  if (isLearningPathCategory(item.primaryCategory)) return 'learningPath';
  if ((item.mimeType ?? '').toLowerCase() === COLLECTION_MIME) return 'collection';
  return 'resource';
}

function isRootLevel(item: ContentSearchItem): boolean {
  const visibility = (item.visibility ?? '').toLowerCase();
  return visibility === 'default' && !item.parent;
}

function filterAndSlice(
  items: ContentSearchItem[] | undefined,
  excludeId?: string,
  limit: number = RELATED_CONTENT_LIMIT
): ContentSearchItem[] {
  if (!items?.length) return [];
  return items
    .filter((item) => isRootLevel(item) && item.identifier !== excludeId)
    .slice(0, limit);
}

export function mapSearchContentToRelatedContentItems(
  items: ContentSearchItem[] | undefined,
  excludeId?: string,
  limit: number = RELATED_CONTENT_LIMIT
): RelatedContentItem[] {
  const filtered = filterAndSlice(items, excludeId, limit);
  return filtered.map((item) => ({
    identifier: item.identifier,
    name: item.name ?? 'Untitled',
    appIcon: item.appIcon ?? item.posterImage ?? item.thumbnail ?? '',
    posterImage: item.posterImage ?? item.appIcon ?? item.thumbnail ?? '',
    mimeType: item.mimeType,
    primaryCategory: item.primaryCategory,
    cardType: cardTypeOf(item),
    leafNodesCount: item.leafNodesCount,
    creator: item.creator ?? item.createdBy ?? 'Unknown',
  }));
}

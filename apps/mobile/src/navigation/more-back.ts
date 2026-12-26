type MoreBackNavigation = {
  canGoBack: () => boolean;
  goBack: () => void;
  getParent: () => MoreBackNavigation | undefined;
};

export function goBackFromMoreScreen(navigation: MoreBackNavigation): void {
  if (navigation.canGoBack()) {
    navigation.goBack();
    return;
  }
  navigation.getParent()?.goBack();
}

export function moreTabIsAwayFromMenu(
  route:
    | {
        state?: {
          index?: number;
          routes?: ReadonlyArray<{ name: string }>;
        };
      }
    | undefined,
): boolean {
  const nested = route?.state;
  if (!nested?.routes || nested.routes.length === 0) {
    return false;
  }
  const index = nested.index ?? nested.routes.length - 1;
  return nested.routes[index]?.name !== 'Menu';
}

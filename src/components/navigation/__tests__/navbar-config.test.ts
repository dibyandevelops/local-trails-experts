import { navGroups, navItems } from '../navbar.config';

describe('navbar configuration', () => {
  it('shows Ride with Guides under Explore instead of the main navigation', () => {
    const mainNavigationHrefs = navItems.map((item) => item.href);
    const groupedNavigationHrefs = navGroups.flatMap((group) =>
      group.sections
        ? group.sections.flatMap((section) => section.items.map((item) => item.href))
        : group.items.map((item) => item.href)
    );
    const explore = navGroups.find((group) => group.label === 'Explore');
    const exploreHrefs = explore?.sections?.flatMap((section) =>
      section.items.map((item) => item.href)
    );

    expect(mainNavigationHrefs).not.toContain('/ride-with-experts');
    expect(groupedNavigationHrefs).toContain('/ride-with-experts');
    expect(exploreHrefs).toContain('/ride-with-experts');
  });
});

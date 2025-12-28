import { allModifiers, allSelectors, type Modifier, type Selector } from './types'
import type { Options } from '../sort-imports/types'
import { computeGroupsNames } from '../../utils/compute-groups-names'
import { doesCustomGroupMatch } from '../../utils/does-custom-group-match';

type ImportMeta = {
  selectors: Selector[];
  modifiers: Modifier[];
  name: string;
};

class GroupName {
  name: string;
  selector: Selector;
  modifiers: Modifier[];

  // Note: modifiers should be sorted by importance (the index in allModifiers).
  constructor(name: string, selector: Selector, modifiers: Modifier[]) {
    this.name = name;
    this.selector = selector;
    this.modifiers = modifiers;
  }

  cmp(other: GroupName): number {
    const selfSelectorIndex = allSelectors.indexOf(this.selector);
    const otherSelectorIndex = allSelectors.indexOf(other.selector);
    if (selfSelectorIndex !== otherSelectorIndex) {
      return selfSelectorIndex < otherSelectorIndex ? -1 : 1;
    }
    const selfModifierCount = this.modifiers.length;
    const otherModifierCount = other.modifiers.length;
    if (selfModifierCount !== otherModifierCount) {
      return selfModifierCount > otherModifierCount ? -1 : 1;
    }
    for (let i = 0; i < selfModifierCount; i++) {
      const selfModifierIndex = allModifiers.indexOf(this.modifiers[i]!);
      const otherModifierIndex = allModifiers.indexOf(other.modifiers[i]!);
      if (selfModifierIndex !== otherModifierIndex) {
        return selfModifierIndex < otherModifierIndex ? -1 : 1;
      }
    }
    return 0;
  }

  doesMatch({ selectors, modifiers }: Pick<ImportMeta, 'selectors' | 'modifiers'>): boolean {
    return selectors.includes(this.selector)
      && this.modifiers.every(modifier => modifiers.includes(modifier));
  }

  static parse(name: string): GroupName | null {
    // the last part must be a selector
    const selector = allSelectors.find(selector => name.endsWith(selector));
    if (!selector) return null;

    const rest = name.slice(0, -selector.length);
    const modifiers = allModifiers.filter(modifier => rest.includes(`${modifier}-`));

    return new GroupName(name, selector, modifiers);
  }
}

export class GroupMatcher {
  // only keep customGroups that are used in options.groups
  private customGroups: Required<Options[number]>['customGroups'];

  private predefinedGroups: GroupName[];

  constructor(options: Required<Options[number]>) {
    const groupsList = computeGroupsNames(options.groups);

    const groupsSet = new Set(groupsList);
    this.customGroups = options.customGroups.filter(group => groupsSet.has(group.groupName));

    const customGroupNameSet = new Set(this.customGroups.map(group => group.groupName));
    this.predefinedGroups = groupsList
      .filter(name => !customGroupNameSet.has(name)) // non-custom group names
      .map(name => GroupName.parse(name)) // parse into GroupName instances
      .filter(groupName => !!groupName) // filter out invalid group names
      .sort((a, b) => a.cmp(b)); // sort by importance
  }

  computeGroup({ selectors, modifiers, name }: ImportMeta) {
    for (const customGroup of this.customGroups) {
      if (doesCustomGroupMatch({ customGroup, selectors, modifiers, elementName: name })) {
        return customGroup.groupName;
      }
    }
    for (const predefinedGroup of this.predefinedGroups) {
      if (predefinedGroup.doesMatch({ selectors, modifiers })) {
        return predefinedGroup.name;
      }
    }
    return 'unknown';
  }
}

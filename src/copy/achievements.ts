/** The Achievements page's own words (src/screens/AchievementsScreen.tsx). Badge names and how to earn them come from the computer. */

import { localized, t } from '../i18n';

export const AchievementsCopy = localized({
  title: 'Achievements',
  about: 'Kept on your computers. Nobody else sees them unless you share them.',
  count: (earned: number, needed: number) =>
    t('{earned} of {needed}').replace('{earned}', String(earned)).replace('{needed}', String(needed)),
  extrasLater: 'A dozen extras show up here once you have all 20.',
  secret: 'Secret',
  secretHow: 'You find this one by accident.',
  earnedOn: (day: string) => t('Earned on {day}').replace('{day}', () => day),
  notYet: 'Not yet',
  close: 'Close',
  noComputer: 'Connect a computer to see your badges.',
  tooOld: 'Update Ghostex on this computer to see your badges.',
  failed: 'Your badges could not be read. Pull down to try again.',
  fullTitle: 'You have all 20 badges',
  fullOffer:
    'You get a free short call with the maker of Ghostex, to get more out of your agents. To claim it, post your picture on X. The post mentions @maddada, and you get a link to pick a time.',
  limited: 'Limited time.',
  fullPlain: 'Show people what you can do with your agents.',
  post: 'Post on X',
  copyPicture: 'Copy picture',
  copied: 'Your picture is copied.',
  copiedForPost: 'Your picture is copied. Paste it into the post.',
});

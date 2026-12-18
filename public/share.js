// Share text and destination for the Facebook group. Change the wording here and in tests/share.test.mjs.
(function (global) {
  'use strict';
  const groupUrl = 'https://www.facebook.com/groups/1316840703839594';
  // Same order as the season modes in season.js: Christmas, year end, New Year.
  const emoji = ['🎁', '⛄️', '🎍'];

  function percentForPost(group, cardNumber) {
    const secondCount = cardNumber === 2 ? group.secondCard.completed.length : 0;
    return (group.completed.length + secondCount) * 4;
  }

  function text({group, achiever, title, percent, bingos, season, url}) {
    return [
      `${group}の${achiever}です！`,
      `「${title}」を達成しました！`,
      `${group}の達成率は${percent}%、${bingos}ビンゴです${emoji[season]}`,
      '#冬休みビンゴ',
      url
    ].join('\n');
  }

  global.WinterBingoShare = Object.freeze({ groupUrl, text, percentForPost });
})(globalThis);

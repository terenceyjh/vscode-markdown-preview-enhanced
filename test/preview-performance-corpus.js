const paragraph =
  '阅读预览需要在宽度变化时重新换行。This paragraph contains ordinary Markdown text, **bold text**, a [local link](#section-0), and `inline code`. '.repeat(
    5,
  );
const image =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="200"><rect width="800" height="200" fill="#d5e9ff"/><text x="20" y="100" font-size="40">Offline image</text></svg>',
  ).toString('base64');

function corpus(fixture) {
  const count = { short: 25, medium: 250, long: 1000, rich: 120, table: 1 }[
    fixture
  ];
  if (fixture === 'table') {
    return (
      '# Long table\n\n| Parameter | Value | Notes |\n| --- | --- | --- |\n' +
      Array.from(
        { length: 600 },
        (_, i) => `| ${i} | 75% | ${paragraph.slice(0, 100)} |`,
      ).join('\n')
    );
  }
  return (
    '# Width performance\n\n' +
    Array.from({ length: count }, (_, i) => {
      const heading =
        fixture === 'rich' || i % 10 === 0 ? `## Section ${i}\n\n` : '';
      const rich =
        fixture === 'rich'
          ? `\n\n| Parameter | Value | Notes |\n| --- | --- | --- |\n| Width | 75% | ${paragraph.slice(0, 100)} |\n| Font | 16px | offline |\n\n$$E = mc^2 + \\sum_{n=1}^{20} \\frac{1}{n^2}$$\n\n<img src="${image}" width="500">\n\n`
          : '';
      return heading + paragraph + '\n\n' + rich;
    }).join('')
  );
}

module.exports = corpus;

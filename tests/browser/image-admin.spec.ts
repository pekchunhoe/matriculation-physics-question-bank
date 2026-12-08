import { test, expect } from './admin-fixture.js';
import { imageFile } from '../image-fixture.js';

test('Only a saved approved revision shows the banner through draft, review, publication and archive', async ({
  page,
  request,
}) => {
  const tax = await (await request.get('/api/taxonomy')).json();
  const topic = tax.topics.find((t: { name: string }) => t.name === 'TEST ONLY Momentum'),
    chapter = tax.chapters.find((c: { id: string }) => c.id === topic.parentId),
    subtopic = tax.subtopics.find((s: { parentId: string }) => s.parentId === topic.id);
  const banner = page.getByText('✓ APPROVED', { exact: true });
  const savedDetails = page.getByText(/^Question ID:/);
  const notice = page.getByRole('status');
  const save = page.getByRole('button', { name: 'Save Question', exact: true });
  const publish = page.getByRole('button', { name: 'Publish Question', exact: true });
  await page.goto('/edit/new');
  await expect(page.locator('input[type=file]')).toHaveCount(2);
  await expect(page.locator('main select')).toHaveCount(6);
  await expect(page.locator('main input[type=number]')).toHaveCount(1);
  for (const [label, value] of [
    ['Syllabus Version', 'legacy-matriculation-physics'],
    ['Semester', 'semester-1'],
    ['Chapter', chapter.id],
    ['Topic', topic.id],
    ['Subtopic (Optional)', subtopic.id],
    ['Difficulty', 'medium'],
  ])
    await page.getByLabel(label, { exact: true }).selectOption(value);
  await page.getByLabel('Total Marks').fill('7');
  const q = await imageFile('TEST ONLY BROWSER QUESTION'),
    a = await imageFile('TEST ONLY BROWSER ANSWER', 750);
  await page
    .getByLabel('Question Picture', { exact: true })
    .setInputFiles({ name: 'question.png', mimeType: q.mimetype, buffer: q.buffer });
  await page
    .getByLabel('Answer Picture', { exact: true })
    .setInputFiles({ name: 'answer.png', mimeType: a.mimetype, buffer: a.buffer });
  await expect(page.getByAltText('Question picture preview')).toBeVisible();
  await save.click();
  await expect(notice).toContainText('Saved draft question');
  await expect(banner).toHaveCount(0);
  const id = page.url().split('/').pop()!;
  await page.reload();
  await expect(page.getByLabel('Total Marks')).toHaveValue('7');
  await expect(page.getByLabel('Difficulty', { exact: true })).toHaveValue('medium');
  await expect(page.getByAltText('Answer picture preview')).toBeVisible();
  await page.getByLabel('Total Marks').fill('8');
  await save.click();
  await expect(notice).toContainText('Saved draft question ' + id);
  await expect(savedDetails).toContainText('draft - revision 2');
  await expect(banner).toHaveCount(0);
  expect(page.url().endsWith(id)).toBe(true);
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Mark for review', exact: true }).click();
  await expect(notice).toContainText('now reviewing');
  await page.getByLabel('Total Marks').fill('9');
  await save.click();
  await expect(notice).toContainText('Saved reviewing question ' + id);
  await expect(savedDetails).toContainText('reviewing - revision 4');
  await expect(banner).toHaveCount(0);

  let release!: () => void;
  const approvalResponse = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/api/questions/' + id + '/status',
    async (route) => {
      await approvalResponse;
      await route.fulfill({ status: 503, json: { error: 'TEST ONLY approval failed' } });
    },
    { times: 1 },
  );
  await publish.click();
  try {
    await expect(publish).toBeDisabled();
    await expect(banner).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByRole('alert')).toContainText('approval failed');
  await expect(savedDetails).toContainText('reviewing - revision 4');
  await expect(notice).toHaveCount(0);
  await expect(banner).toHaveCount(0);

  await publish.click();
  await expect(notice).toContainText('now approved');
  await expect(banner).toBeInViewport({ ratio: 1 });
  await expect(savedDetails).toContainText('approved - revision 5');
  await expect(page.getByLabel('Confirm replacement of the published question')).toBeVisible();
  await page.reload();
  await expect(banner).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole('link', { name: 'Preview saved question', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Question', exact: true })).toBeVisible();
  await expect(banner).toHaveCount(0);
  await page.getByRole('link', { name: 'Edit question', exact: true }).click();
  await expect(banner).toBeInViewport({ ratio: 1 });
  await page.getByLabel('Confirm replacement of the published question').check();
  await page.getByLabel('Total Marks').fill('10');
  await save.click();
  await expect(notice).toContainText('Saved approved question ' + id);
  await expect(savedDetails).toContainText('approved - revision 6');
  await expect(banner).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Archive Question', exact: true }).click();
  await expect(notice).toContainText('now retired');
  await expect(banner).toHaveCount(0);
});

test('Optional subtopic permits paired upload, clearing, topic changes and adding later without replacing assets', async ({
  page,
  request,
}) => {
  const tax = await (await request.get('/api/taxonomy')).json();
  const topic = tax.topics.find((t: { name: string }) => t.name === 'TEST ONLY Momentum');
  const dynamics = tax.topics.find((t: { name: string }) => t.name === 'TEST ONLY Dynamics');
  const subtopic = tax.subtopics.find((s: { parentId: string }) => s.parentId === topic.id);
  await page.goto('/edit/new');
  const optional = page.getByLabel('Subtopic (Optional)', { exact: true });
  await expect(optional).toHaveValue('');
  await expect(optional.locator('option:checked')).toHaveText('None / Not specified');
  expect(await optional.getAttribute('required')).toBeNull();
  for (const [label, value] of [
    ['Syllabus Version', 'legacy-matriculation-physics'],
    ['Semester', 'semester-1'],
    ['Chapter', topic.parentId],
    ['Topic', topic.id],
    ['Difficulty', 'medium'],
  ])
    await page.getByLabel(label, { exact: true }).selectOption(value);
  await optional.selectOption(subtopic.id);
  await page.getByLabel('Topic', { exact: true }).selectOption(dynamics.id);
  await expect(optional).toHaveValue('');
  await page.getByLabel('Topic', { exact: true }).selectOption(topic.id);
  await page.getByLabel('Total Marks').fill('6');
  for (const role of ['Question', 'Answer']) {
    const f = await imageFile('TEST ONLY OPTIONAL SUBTOPIC ' + role);
    await page
      .getByLabel(role + ' Picture', { exact: true })
      .setInputFiles({ name: role + '.png', mimeType: f.mimetype, buffer: f.buffer });
  }
  await page.screenshot({
    path: 'data/architecture-refactor/optional-subtopic-form.png',
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Save Question', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved draft question');
  const id = page.url().split('/').pop()!;
  const before = await (await request.get('/api/questions/' + id)).json();
  expect(before.subtopicId).toBeNull();
  for (const choice of [subtopic.id, '']) {
    await page.reload();
    await expect(page.getByLabel('Total Marks')).toHaveValue('6');
    await optional.selectOption(choice);
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/questions/' + id) && r.request().method() === 'PUT',
    );
    await page.getByRole('button', { name: 'Save Question', exact: true }).click();
    expect((await saved).status()).toBe(200);
    const after = await (await request.get('/api/questions/' + id)).json();
    expect(after.id).toBe(id);
    expect(after.subtopicId).toBe(choice || null);
    expect(after.questionImage).toEqual(before.questionImage);
    expect(after.answerImage).toEqual(before.answerImage);
  }
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Publish Question', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('now approved');
  await page.getByRole('button', { name: 'Archive Question', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('now retired');
});
test('Failed save shows an error without success or premature navigation', async ({
  page,
  request,
}) => {
  const rows = (await (await request.get('/api/questions?limit=1')).json()).items,
    id = rows[0].id;
  await page.goto('/edit/' + id);
  await expect(page.getByLabel('Total Marks')).toHaveValue('5');
  await page.getByLabel('Confirm replacement of the published question').check();
  await page.route('**/api/questions/' + id, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'TEST ONLY durable save failed' }),
        })
      : route.continue(),
  );
  await page.getByRole('button', { name: 'Save Question', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('durable save failed');
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.getByText('✓ APPROVED', { exact: true })).toBeVisible();
  expect(page.url().endsWith(id)).toBe(true);
});
test('Missing existing question cannot accidentally become a new question', async ({ page }) => {
  await page.goto('/edit/does-not-exist');
  await expect(page.getByRole('alert')).toContainText('not found');
  await expect(page.getByRole('button', { name: 'Save Question', exact: true })).toBeDisabled();
});
test('Administrators create an authoritative subtopic under the selected topic', async ({
  page,
  request,
}) => {
  const tax = await (await request.get('/api/taxonomy')).json(),
    topic = tax.topics.find((t: { name: string }) => t.name === 'TEST ONLY Dynamics');
  await page.goto('/curriculum');
  const panel = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Add a curriculum record', exact: true }) });
  await panel.getByLabel('Record type', { exact: true }).selectOption('subtopics');
  await panel.getByLabel('Parent topics', { exact: true }).selectOption(topic.id);
  await panel.getByLabel('Name', { exact: true }).fill('TEST ONLY Admin supplied subtopic');
  await panel.getByRole('button').click();
  await expect(panel.getByRole('status')).toContainText('added');
  const after = await (await request.get('/api/taxonomy')).json();
  expect(
    after.subtopics.find((s: { name: string }) => s.name === 'TEST ONLY Admin supplied subtopic')
      .parentId,
  ).toBe(topic.id);
});

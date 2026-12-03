import { expect, test } from '@playwright/test';

// Contra o compose do back-office com o Validador MQD de verdade (perfil "coletor"), com a spec 009 do BFF. Só lê: as
// ações (reconhecer, carregar, reprocessar) mudam o estado do MQD e ficam nos testes de componente.

test('Engenharia vê as outras instituições e o detalhe de um erro do MQD @coletor', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('engenharia');
  const menu = page.getByRole('navigation', { name: 'Menu principal' });

  await menu.getByRole('button', { name: 'Prévia do IQD' }).click();
  await expect(page.getByRole('heading', { name: 'MQD › Prévia do IQD' })).toBeVisible();
  await expect(page.getByLabel('Saúde do Validador MQD')).toBeVisible();

  await menu.getByRole('button', { name: 'Outras instituições' }).click();
  // O seletor abre na última 1 hora; 30 dias pegam a massa que já está no ambiente, e o período segue para os Erros.
  await page.getByLabel('Período', { exact: true }).selectOption('30d');
  await expect(page.getByRole('table', { name: 'Instituições' })).toBeVisible();

  await menu.getByRole('button', { name: 'Erros' }).click();
  await page.getByRole('button', { name: /^Ver o erro em / }).first().click();
  const painel = page.getByRole('dialog', { name: 'Detalhe do erro' });
  await expect(painel.getByText('Interações por hora')).toBeVisible();
  await expect(painel.getByText('Schema oficial').or(painel.getByText('Regra de negócio')).first()).toBeVisible();
});

test('Engenharia desce do banco com a pior nota até a resposta mascarada @coletor', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('engenharia');
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Outras instituições' }).click();
  await page.getByLabel('Período', { exact: true }).selectOption('30d');
  await page.getByRole('table', { name: 'Instituições' }).getByRole('button', { name: /^Investigar / }).first().click();
  await expect(page.getByRole('status', { name: 'Por que esta nota' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Trilha' })).toContainText('Outras instituições');
  await page.getByRole('table', { name: 'Erros que derrubam a nota' }).getByRole('button', { name: /^Investigar / }).first().click();
  await expect(page.getByText('A regra quebrada')).toBeVisible();
  await page.getByRole('button', { name: /^Ver a resposta / }).first().click();
  await expect(page.getByRole('region', { name: 'A resposta mascarada' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('status', { name: 'Por que esta nota' })).toBeVisible();
});

test('Atendimento não vê o menu MQD', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('atendimento');
  await expect(page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Prévia do IQD' })).toHaveCount(0);
});

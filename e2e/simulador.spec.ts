import { expect, test } from '@playwright/test';

// Contra o compose do back-office com a spec 004 do BFF e o Simulador de verdade. O teste muda o perfil do
// banco-lento e volta ao que era, para o Simulador ficar como estava.

test('Configuração muda o perfil de um banco simulado e vê a auditoria', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('configuracao');
  const menu = page.getByRole('navigation', { name: 'Menu principal' });
  await menu.getByRole('button', { name: 'Bancos simulados' }).click();
  const tabela = page.getByRole('table', { name: 'Bancos simulados' });
  const linha = tabela.getByRole('row', { name: /Banco Lento/ });
  const original = (await linha.getByRole('cell').first().textContent())!.trim();
  const novo = original === 'instavel' ? 'lento' : 'instavel';

  for (const [perfil, motivo] of [
    [novo, 'teste de ponta a ponta do portal'],
    [original, 'volta ao perfil de antes do teste'],
  ] as const) {
    await page.getByRole('button', { name: 'Mudar Banco Lento' }).click();
    const painel = page.getByRole('complementary', { name: 'Mudar Banco Lento' });
    await painel.getByLabel('Perfil de comportamento').selectOption(perfil);
    await painel.getByLabel('Motivo da mudança').fill(motivo);
    await painel.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Mudança aplicada. A coleta reage nos próximos minutos.')).toBeVisible();
    await expect(linha.getByRole('cell').first()).toHaveText(perfil);
  }

  await menu.getByRole('button', { name: 'Auditoria' }).click();
  await expect(page.getByRole('table', { name: 'Auditoria' })).toContainText('teste de ponta a ponta do portal');
});

test('Engenharia vê os bancos simulados sem mudar', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('engenharia');
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Bancos simulados' }).click();
  await expect(page.getByRole('table', { name: 'Bancos simulados' })).toContainText('Banco Lento');
  await expect(page.getByRole('button', { name: 'Mudar Banco Lento' })).toHaveCount(0);
});

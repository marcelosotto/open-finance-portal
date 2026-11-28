import { expect, test } from '@playwright/test';

// Contra o compose do back-office com o Coletor de verdade (perfil "coletor"), com a spec 005 do BFF. O teste muda o
// teto da cota e volta ao que era, para o Coletor ficar como estava.

test('Configuração muda a cota da coleta e volta ao que era', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('configuracao');
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Configuração do Coletor' }).click();
  const cota = page.getByRole('table', { name: 'Valores de Cota da coleta' });
  const linha = cota.getByRole('row', { name: /Teto da coleta/ });
  const original = (await linha.getByRole('cell').first().textContent())!.trim();
  const novo = original === '21' ? '20' : '21';

  for (const [teto, motivo] of [
    [novo, 'teste de ponta a ponta do portal'],
    [original, 'volta ao teto de antes do teste'],
  ] as const) {
    await page.getByRole('button', { name: 'Editar Cota da coleta' }).click();
    const form = page.getByRole('form', { name: 'Editar Cota da coleta' });
    await form.getByLabel(/Teto da coleta/).fill(teto);
    await form.getByLabel('Motivo da mudança').fill(motivo);
    await form.getByRole('button', { name: 'Salvar' }).click();
    await expect(linha.getByRole('cell').first()).toHaveText(teto);
  }

  await expect(page.getByText(/última mudança: caio.teste/).first()).toBeVisible();
});

test('Engenharia vê as transmissoras sem mudar', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('engenharia');
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Instituições e endpoints' }).click();
  await expect(page.getByRole('table', { name: 'Transmissoras' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Nova transmissora' })).toHaveCount(0);
});

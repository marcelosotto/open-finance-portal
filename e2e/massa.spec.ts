import { expect, test } from '@playwright/test';

// Contra o Simulador de verdade do compose (nos dois perfis), com a spec 007 do BFF. Só leitura: não muda a massa.

test('Engenharia vê a massa e as receptoras sem credenciais', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('engenharia');
  const menu = page.getByRole('navigation', { name: 'Menu principal' });
  await menu.getByRole('button', { name: 'Massa de dados' }).click();
  await expect(page.getByLabel('Resumo da massa')).toContainText('clientes');
  await expect(page.getByRole('button', { name: '+ Novo lote' })).toHaveCount(0);

  await menu.getByRole('button', { name: 'Receptoras do Simulador' }).click();
  const tabela = page.getByRole('table', { name: 'Receptoras' });
  await expect(tabela).toContainText('✓ padrão');
  await expect(tabela).not.toContainText('teste-senha');
});

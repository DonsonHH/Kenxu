// A first-login session can sign out before the normal workspace is available.
export async function clickSignOut(page) {
 const menu=page.getByRole('button',{name:'用户菜单',exact:true});
 if(await menu.isVisible()&&await menu.getAttribute('aria-expanded')!=='true')await menu.click();
 await page.getByRole('button',{name:'退出',exact:true}).click();
}

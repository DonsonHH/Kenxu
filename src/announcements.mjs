// Announcement copy is versioned so a new notice is never hidden by an older
// notice's browser-local 24-hour preference. No subscription material belongs here.
export function userAnnouncements(nodes){
 const names=new Set(nodes.map(node=>node.name)),notices=[];
 const standard=['US@Aether🇺🇸','US@Aether3','Aether@US3🇺🇸'].find(name=>names.has(name));
 const residential=['US@AetherIPv6🇺🇸','US@AetherIPv6'].find(name=>names.has(name));
 if(standard&&residential)notices.push({
  id:'us-route-usage',revision:'2026-11-20.1',publishedAt:'2026-11-20',
  title:'美国线路怎么选',
  nodeName:residential,
  message:'下载数据集、模型或其他大文件，请连接「'+standard+'」。需要家宽出口时，请选择「'+residential+'」。',
  steps:['在客户端更新 Kenxu 订阅。','Clash 和 Stash 可在「Donson - Proxy」选择线路，也可在「AI Policy」选择家宽。Shadowrocket 可直接从节点列表选择。'],
  note:'家宽线路走 IPv6 出口。遇到仅支持 IPv4 的网站，请切回普通线路。',
 });
 if(standard)notices.push({
  id:'us3-launch',revision:'2026-10-26.1',publishedAt:'2026-10-26',
  title:'美国 US3 新线路已上线',
  nodeName:standard,quota:'2 TB / 月',quotaLabel:'整机共享流量',
  message:'下载数据集、模型或其他大文件时，建议切换到普通美国 US3 线路。',
  steps:['先在客户端更新 Kenxu 订阅。','在「Donson - Proxy」中选择「'+standard+'」，完成下载后可切回原来的线路。'],
  note:'2 TB 为 US3 整台服务器每月共享额度，并非每人额度；住宅 IPv6 线路使用另一份额度。',
 });
 return notices;
}

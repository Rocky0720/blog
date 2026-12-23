obj = JSON.parse(SearchResult);

function check() {
    return false;
}

let input = document.getElementById('input')
let result = document.getElementById('resultlist')

input.addEventListener("focus", e => {
    result.id = 'active'
    result.style.overflow = 'auto'
    result.style.padding = '3px'
})
input.addEventListener("blur", e => {
    result.id = 'resultlist'
    result.style.overflow = 'hidden'
    result.style.padding = '0'
})

function escapeHTML(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function countOf(str, kw) {
    if (!kw) { return 0 }
    return String(str).split(kw).length - 1
}

function highlight(str, kw) {
    var text = escapeHTML(str)
    var key = escapeHTML(kw)
    if (!key) { return text }
    return text.split(key).join('<mark>' + key + '</mark>')
}

function searchtext() {
    var kw = input.value.trim()

    if (kw === '') {
        result.innerHTML = '<i>- 搜索 -</i><hr><p align="center">输入关键词以在文章标题及正文中查询</p>'
        return
    }

    var titleHits = []
    var textHits = []

    obj.forEach(function (item) {
        var title = item.title || ''
        var text = item.text || ''
        var titleCount = countOf(title, kw)
        var textCount = countOf(text, kw)
        if (titleCount > 0) { titleHits.push(item) }
        if (textCount > 0) { textHits.push({ post: item, count: textCount }) }
    })

    // 正文结果按匹配次数从多到少排序
    textHits.sort(function (a, b) { return b.count - a.count })

    var entries = []

    titleHits.forEach(function (item) {
        entries.push('<div class="result-item" data-href="' + item.path + '"><h4><a href="' + item.path + '" class="resulttitle">' + highlight(item.title, kw) + '</a></h4>' +
            '<em>-标题匹配</em><p class="showbox">' + escapeHTML((item.text || '').substring(0, 100)) + '</p></div>')
    })

    textHits.forEach(function (hit) {
        var text = hit.post.text || ''
        var start = text.indexOf(kw) - 15
        if (start < 0) { start = 0 }
        entries.push('<div class="result-item" data-href="' + hit.post.path + '"><h4><a href="' + hit.post.path + '" class="resulttitle">' + escapeHTML(hit.post.title) + '</a></h4>' +
            '<em>-' + hit.count + '个结果</em><p class="showbox">...' + highlight(text.substring(start, start + 100), kw) + '</p></div>')
    })

    var head = '<i>"' + escapeHTML(kw) + '"</i>'
    var body = entries.length > 0 ? entries.join('<hr>') : '<p align="center">没有找到结果</p>'

    result.innerHTML = head + '<hr>' + body +
        '<hr><a href="https://github.com/ravelloh/RPageSearch" class="tr">o11ama</a>'
}

// 从网址读取关键词（侧边栏表单提交的是 q，兼容 search），自动填入并展开结果
const urlParams = new URLSearchParams(window.location.search)
const searchQuery = urlParams.get('q') || urlParams.get('search') || ''
if (searchQuery) {
    input.value = searchQuery
    searchtext()
    input.focus()
}

// whole result clickable: click anywhere on a search result to open the post
result.addEventListener('click', function (e) {
    var item = e.target.closest('.result-item')
    if (item && item.dataset.href) { window.location.href = item.dataset.href }
})

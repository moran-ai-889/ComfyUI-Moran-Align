export const ICON_BASE = new URL("../icons/", import.meta.url).href;

export const COLOR_GROUPS = [
    { name: "🌿 绿色系", colors: [
        { name: "竹青", color: "#789262" }, { name: "松绿", color: "#4A6A59" },
        { name: "灰绿", color: "#7A8B7B" }, { name: "奶绿", color: "#C2D1B3" },
        { name: "蟹壳青", color: "#3A5F60" }, { name: "石绿", color: "#2D6A4F" }
    ]},
    { name: "🌊 蓝色系", colors: [
        { name: "黛蓝", color: "#425066" }, { name: "藏青", color: "#2E4A62" },
        { name: "天青", color: "#2A6F97" }, { name: "霁青", color: "#5D8CA8" },
        { name: "靛蓝", color: "#385A7C" }, { name: "群青", color: "#4B5CC4" }
    ]},
    { name: "🌸 红色系", colors: [
        { name: "藕荷", color: "#B565E0" }, { name: "丁香紫", color: "#A782A1" },
        { name: "胭脂", color: "#9D2933" }, { name: "朱砂", color: "#FF461F" },
        { name: "绛紫", color: "#6C3352" }, { name: "绯红", color: "#C04851" }
    ]},
    { name: "🌻 黄色系", colors: [
        { name: "赭石", color: "#A0522D" }, { name: "秋香", color: "#D9B611" },
        { name: "藤黄", color: "#DAA520" }, { name: "缃色", color: "#F0C239" },
        { name: "琥珀", color: "#CA6924" }, { name: "赤金", color: "#E6A23C" }
    ]},
    { name: "🌑 黑白灰", colors: [
        { name: "墨黑", color: "#2B2B2B" }, { name: "苍青", color: "#7E8C8D" },
        { name: "月白", color: "#D6ECF0" }, { name: "银灰", color: "#999999" },
        { name: "玄色", color: "#3D3B4F" }, { name: "素白", color: "#E0E0E0" }
    ]}
];

export function getIconHTML(fileName, emojiFallback) {
    return `<img src="${ICON_BASE}${fileName}" onerror="this.style.display='none';this.nextElementSibling.style.display='inline';" />
            <span style="display:none;font-size:16px;">${emojiFallback}</span>`;
}
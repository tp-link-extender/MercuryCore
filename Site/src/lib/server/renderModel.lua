game:GetService("ScriptContext").ScriptsDisabled = true
game:GetService("HttpService").HttpEnabled = true
game:GetService("ContentProvider"):SetBaseUrl("http://" .. _BASE_URL .. "/")
local insert = game:GetService("InsertService")
insert:SetAssetUrl(_BASE_URL .. "/asset?id=%d")
insert:SetAssetVersionUrl(_BASE_URL .. "/asset?assetversionid=%d")

local function post(data)
	game:HttpPost(_PING_URL, data, true, "text/json")
end

post("Rendering")
print(string.format("[%s] Starting new render for %s Id %s", game.JobId, _RENDER_TYPE, _ASSET_ID))
for _, object in pairs(game:GetObjects(_MODEL_LOCATION)) do
	pcall(function() object.Parent = workspace end)
end

local generator = game:GetService("ThumbnailGenerator")
local image = generator:Click("PNG", 1024, 1024, true, _CROP)
print(string.format("[%s] Rendered model", game.JobId))
for attempt = 1, 3 do
	local ok, err = pcall(post, "Completed\n" .. image)
	if ok then return end
	print(string.format("[%s] Upload attempt %d failed: %s", game.JobId, attempt, tostring(err)))
end

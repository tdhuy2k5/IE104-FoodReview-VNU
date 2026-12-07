using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using FoodReview.Api.Services;

namespace FoodReview.Api.Tests;

public class GeminiServiceTests
{
    [Fact]
    public async Task MissingApiKeyReturnsSafeConfigurationFallbackWithoutNetworkRequest()
    {
        var handler = new StubHandler((_, _) => throw new InvalidOperationException("Unexpected network request"));
        using var client = new HttpClient(handler);
        var service = CreateService(client, new Dictionary<string, string?>());

        Assert.False(service.IsConfigured);
        Assert.Null(await service.GetEmbeddingAsync("test query"));
        Assert.Contains("chưa được cấu hình", await service.GenerateAnswerAsync("system", "question"), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task GeminiHttpFailureReturnsFallbackInsteadOfThrowing()
    {
        var handler = new StubHandler((_, _) => Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.ServiceUnavailable)));
        using var client = new HttpClient(handler);
        var service = CreateService(client, new Dictionary<string, string?> { ["Gemini:ApiKey"] = "test-only-key" });

        var reply = await service.GenerateAnswerAsync("system", "question");

        Assert.True(service.IsConfigured);
        Assert.Contains("đang bận", reply, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task GenerateAnswerRequestsMinimalThinkingAndReturnsModelText()
    {
        var handler = new StubHandler(async (request, _) =>
        {
            var body = await request.Content!.ReadAsStringAsync();
            Assert.Contains("MINIMAL", body, StringComparison.Ordinal);
            return new HttpResponseMessage(System.Net.HttpStatusCode.OK)
            {
                Content = new StringContent(
                    "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Quán A bán phở ngon.\"}]},\"finishReason\":\"STOP\"}]}",
                    System.Text.Encoding.UTF8,
                    "application/json")
            };
        });
        using var client = new HttpClient(handler);
        var service = CreateService(client, new Dictionary<string, string?> { ["Gemini:ApiKey"] = "test-only-key" });

        var reply = await service.GenerateAnswerAsync("system", "question");

        Assert.Equal("Quán A bán phở ngon.", reply);
    }

    [Fact]
    public async Task InvalidEmbeddingResponseFallsBackToKeywordSearch()
    {
        var handler = new StubHandler((_, _) => Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.OK)
        {
            Content = new StringContent("{\"embedding\":{\"values\":[0.1,0.2]}}", System.Text.Encoding.UTF8, "application/json")
        }));
        using var client = new HttpClient(handler);
        var service = CreateService(client, new Dictionary<string, string?> { ["Gemini:ApiKey"] = "test-only-key" });

        Assert.Null(await service.GetEmbeddingAsync("test query"));
    }

    private static GeminiService CreateService(HttpClient client, IDictionary<string, string?> settings)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        return new GeminiService(client, configuration, NullLogger<GeminiService>.Instance);
    }

    private sealed class StubHandler(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            handler(request, cancellationToken);
    }
}

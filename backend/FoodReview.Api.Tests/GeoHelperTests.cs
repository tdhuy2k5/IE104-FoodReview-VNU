using FoodReview.Api.Helpers;

namespace FoodReview.Api.Tests;

public class GeoHelperTests
{
    [Fact]
    public void OptionalCoordinatePairAllowsOnlyBothMissingOrBothValid()
    {
        Assert.True(GeoHelper.HasValidOptionalCoordinatePair(null, null));
        Assert.True(GeoHelper.HasValidOptionalCoordinatePair(10.8753844, 106.7993009));
        Assert.False(GeoHelper.HasValidOptionalCoordinatePair(10.8753844, null));
        Assert.False(GeoHelper.HasValidOptionalCoordinatePair(null, 106.7993009));
        Assert.False(GeoHelper.HasValidOptionalCoordinatePair(90.01, 106.7993009));
        Assert.False(GeoHelper.HasValidOptionalCoordinatePair(10.8753844, 180.01));
        Assert.False(GeoHelper.HasValidOptionalCoordinatePair(double.NaN, 106.7993009));
        Assert.False(GeoHelper.HasValidOptionalCoordinatePair(10.8753844, double.PositiveInfinity));
    }

    [Fact]
    public void DistanceRejectsMissingAndInvalidPositions()
    {
        Assert.Null(GeoHelper.CalculateDistanceKm(null, null, 10.8, 106.8));
        Assert.Null(GeoHelper.CalculateDistanceKm(10.8, 106.8, null, 106.8));
        Assert.Null(GeoHelper.CalculateDistanceKm(999, 106.8, 10.8, 106.8));
        Assert.Null(GeoHelper.CalculateDistanceKm(10.8, 106.8, 10.8, 181));
    }

    [Fact]
    public void DistanceRetainsPrecisionForCorrectNearestFirstOrdering()
    {
        var distance = GeoHelper.CalculateDistanceKm(10.8753844, 106.7993009, 10.8753944, 106.7993009);

        Assert.NotNull(distance);
        Assert.InRange(distance.Value, 0.0010, 0.0012);
        Assert.NotEqual(Math.Round(distance.Value, 2), distance.Value);
    }

    [Fact]
    public void AntipodalCoordinatesProduceAFiniteDistance()
    {
        var distance = GeoHelper.CalculateDistanceKm(0, 0, 0, 180);

        Assert.NotNull(distance);
        Assert.True(double.IsFinite(distance.Value));
        Assert.InRange(distance.Value, 20000, 20020);
    }
}
